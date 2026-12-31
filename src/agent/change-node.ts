import { frameOf, type DesignDocument } from '../design/design-document'
import type { DesignNode, FrameNode, Layout, Paint, TextStyle } from '../design/design-node'
import { applyOperations, update, type Operation } from '../design/operations'
import { addLayout, removeLayout, setSizing, sizingOptions } from '../editor/auto-layout'
import { replaceText, restyleText } from '../editor/edit-text'
import type { Rect } from '../editor/geometry'
import { resizeNode } from '../editor/resize-node'
import { readShadows } from './css-values'
import type { FieldChanges } from './tool-schemas'

const ANY = ['name', 'x', 'y', 'width', 'height', 'opacity', 'shadow']
const BOX = [...ANY, 'fill', 'borderColor', 'borderWidth']
const LAYOUT = ['gap', 'padding', 'justify', 'align']
const TEXT_STYLE = ['color', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing']

const ACCEPTED: Record<DesignNode['type'], string[]> = {
  frame: [...BOX, 'radius', 'layout', ...LAYOUT],
  rect: [...BOX, 'radius'],
  ellipse: BOX,
  text: [...ANY, 'text', 'textAlign', ...TEXT_STYLE],
  vector: [...ANY, 'fill'],
}

/** Works out the operations for one layer, or throws with what is wrong and what would work. */
export function changeNode(
  start: DesignDocument,
  id: string,
  set: FieldChanges,
  rectOf: (id: string) => Rect | null,
): Operation[] {
  let document = start
  const operations: Operation[] = []
  const apply = (added: Operation[]) => {
    document = applyOperations(document, added)
    operations.push(...added)
  }
  const get = (): DesignNode => {
    const node = document.nodes.get(id)
    if (!node) throw new Error(`There is no layer with the ID ${id}. Use find_nodes to look for it.`)
    return node
  }

  const { type } = get()
  const wrong = Object.keys(set).filter((field) => !ACCEPTED[type].includes(field))
  if (wrong.length > 0) {
    throw new Error(
      `${id} is a ${type}, which does not have: ${wrong.join(', ')}. It has: ${ACCEPTED[type].join(', ')}.`,
    )
  }

  if (set.layout !== undefined) apply(changeDirection(document, get(), set.layout, rectOf))
  apply(changeLayout(get(), set))

  for (const side of ['width', 'height'] as const) {
    const value = set[side]
    const node = get()
    if (value === undefined) continue
    if (typeof value === 'number') {
      apply(update(node, resizeNode(node, rectOf(id) ?? node, { [side]: value })))
      continue
    }
    const options = sizingOptions(document, node)
    if (!options.includes(value)) {
      throw new Error(
        value === 'hug'
          ? `${id} cannot hug. Only text, and frames with a layout, can.`
          : `${id} cannot fill, because its parent does not have a layout.`,
      )
    }
    apply(setSizing(document, node, side, value, rectOf))
  }

  if (set.x !== undefined || set.y !== undefined) {
    const node = get()
    if (node.position === 'flow' && frameOf(document, node.parentId)?.layout) {
      throw new Error(`${id} is placed by its parent’s layout, so x and y do nothing. Use move_nodes, or change the gap or padding of ${node.parentId}.`)
    }
    apply(update(node, { x: set.x ?? node.x, y: set.y ?? node.y }))
  }
  if (set.name !== undefined) apply(update(get(), { name: set.name }))
  if (set.opacity !== undefined) apply(update(get(), { opacity: set.opacity }))
  if (set.shadow !== undefined) {
    const shadows = readShadows(set.shadow)
    if (!shadows) throw new Error('shadow must be a CSS box-shadow such as "0px 4px 12px #00000026", or none.')
    apply(update(get(), { shadows }))
  }
  apply(changeLook(get(), set))
  apply(changeText(get(), set))
  return operations
}

function changeDirection(
  document: DesignDocument,
  node: DesignNode,
  layout: 'row' | 'column' | 'none',
  rectOf: (id: string) => Rect | null,
): Operation[] {
  if (node.type !== 'frame') return []
  if (layout === 'none') return node.layout ? removeLayout(document, node, rectOf) : []
  if (node.layout) return update(node, { layout: { ...node.layout, direction: layout } })
  const added = addLayout(document, node, rectOf)
  const next = applyOperations(document, added).nodes.get(node.id)
  if (next?.type !== 'frame' || !next.layout) return added
  return [...added, ...update(next, { layout: { ...next.layout, direction: layout } })]
}

function changeLayout(node: DesignNode, set: FieldChanges): Operation[] {
  const { gap, padding, justify, align } = set
  if (gap === undefined && padding === undefined && !justify && !align) return []
  if (node.type !== 'frame' || !node.layout) {
    throw new Error(`${node.id} has no layout, so gap, padding, justify and align do nothing. Set layout to row or column in the same update.`)
  }
  return update(node, {
    layout: {
      ...node.layout,
      ...(gap !== undefined && { gap }),
      ...(padding !== undefined && { padding: fourSides(padding) }),
      ...(justify && { justify }),
      ...(align && { align }),
    },
  })
}

function fourSides(padding: number | number[]): Layout['padding'] {
  if (typeof padding === 'number') return [padding, padding, padding, padding]
  const [top = 0, right = 0, bottom = 0, left = 0] = padding
  return [top, right, bottom, left]
}

function changeLook(node: DesignNode, set: FieldChanges): Operation[] {
  const { fill, borderColor, borderWidth, radius } = set
  const fills: Paint[] | null =
    fill === undefined ? null : fill === 'none' ? [] : [{ type: 'solid', color: fill }]
  if (node.type === 'text') return []
  if (node.type === 'vector') {
    return fills ? update(node, { paths: node.paths.map((path) => ({ ...path, fills })) }) : []
  }
  const hasBorder = borderColor !== undefined || borderWidth !== undefined
  const width = borderWidth ?? node.border?.width ?? 1
  const color = borderColor ?? node.border?.color ?? '#000000'
  const corners: FrameNode['radius'] | null =
    radius === undefined ? null : [radius, radius, radius, radius]
  return update(node, {
    ...(fills && { fills }),
    ...(hasBorder && {
      border: width > 0 ? { width, color, align: node.border?.align ?? 'inside' } : undefined,
    }),
    ...(corners && { radius: corners }),
  })
}

function changeText(node: DesignNode, set: FieldChanges): Operation[] {
  if (node.type !== 'text') return []
  const { color, fontFamily, fontSize, fontWeight, lineHeight, letterSpacing } = set
  const given = { color, fontFamily, fontSize, fontWeight, lineHeight, letterSpacing }
  const style: Partial<TextStyle> = Object.fromEntries(
    Object.entries(given).filter(([, value]) => value !== undefined),
  )
  const runs = set.text === undefined ? node.runs : replaceText(node.runs, set.text)
  return update(node, {
    runs: Object.keys(style).length > 0 ? restyleText({ ...node, runs }, style) : runs,
    ...(set.textAlign && { align: set.textAlign }),
  })
}
