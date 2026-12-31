import { childrenOf, frameOf, type DesignDocument } from '../design/design-document'
import type { DesignNode, FrameNode, Layout, Sizing } from '../design/design-node'
import { update, type Operation } from '../design/operations'
import { orderKeys } from '../design/order-key'
import { surround, type Rect } from './geometry'
import { leaveLayout } from './place-nodes'
import { resizeNode } from './resize-node'

type RectOf = (id: string) => Rect | null
type Side = 'width' | 'height'

/** Turns auto layout on, with a direction, gap and padding that match how things already look. */
export function addLayout(document: DesignDocument, frame: FrameNode, rectOf: RectOf): Operation[] {
  const box = rectOf(frame.id)
  const placed = childrenOf(document, frame.id).flatMap((node) => {
    const rect = rectOf(node.id)
    return rect ? [{ node, rect }] : []
  })
  const content = surround(placed.map(({ rect }) => rect))
  if (!box || !content) {
    return update(frame, { layout: { ...EMPTY_LAYOUT, padding: [16, 16, 16, 16] } })
  }

  const isRow = sideBySide(placed.map(({ rect }) => rect))
  const start = (rect: Rect) => (isRow ? rect.x : rect.y)
  const end = (rect: Rect) => (isRow ? rect.x + rect.width : rect.y + rect.height)
  placed.sort((a, b) => start(a.rect) - start(b.rect))
  const gaps = placed.slice(1).map(({ rect }, index) => {
    const previous = placed[index]
    return previous ? start(rect) - end(previous.rect) : 0
  })
  const inset = (value: number) => Math.max(0, Math.round(value))
  const layout: Layout = {
    ...EMPTY_LAYOUT,
    direction: isRow ? 'row' : 'column',
    gap: gaps.length > 0 ? inset(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length) : 8,
    padding: [
      inset(content.y - box.y),
      inset(box.x + box.width - content.x - content.width),
      inset(box.y + box.height - content.y - content.height),
      inset(content.x - box.x),
    ],
    align: findAlign(placed.map(({ rect }) => rect), isRow),
  }
  const keys = orderKeys(placed.length)
  return [
    ...update(frame, { layout, sizing: { width: 'hug', height: 'hug' } }),
    ...placed.flatMap(({ node }, index): Operation[] => {
      const order = keys[index] ?? node.order
      const place = { parentId: node.parentId, order: node.order }
      return [
        { op: 'move', id: node.id, from: place, to: { ...place, order } },
        ...update(node, { position: 'flow' }),
      ]
    }),
  ]
}

const EMPTY_LAYOUT: Layout = {
  direction: 'column',
  gap: 8,
  padding: [0, 0, 0, 0],
  justify: 'start',
  align: 'start',
  firstOnTop: false,
}

function sideBySide(rects: Rect[]): boolean {
  const spread = (values: number[]) => Math.max(...values) - Math.min(...values)
  const across = spread(rects.map((rect) => rect.x + rect.width / 2))
  const down = spread(rects.map((rect) => rect.y + rect.height / 2))
  return across > down
}

/** Whether things already line up on their near edge, centre or far edge. */
function findAlign(rects: Rect[], isRow: boolean): Layout['align'] {
  if (rects.length < 2) return 'start'
  const offBy = (share: number) => {
    const lines = rects.map((rect) =>
      isRow ? rect.y + rect.height * share : rect.x + rect.width * share,
    )
    return Math.max(...lines) - Math.min(...lines)
  }
  if (offBy(0) <= 1) return 'start'
  if (offBy(0.5) <= 1) return 'center'
  return offBy(1) <= 1 ? 'end' : 'start'
}

/** Turns auto layout off and leaves everything where it is. */
export function removeLayout(
  document: DesignDocument,
  frame: FrameNode,
  rectOf: RectOf,
): Operation[] {
  const box = rectOf(frame.id)
  if (!box) return []
  const { width, height } = frame.sizing
  return [
    ...update(frame, {
      layout: undefined,
      ...resizeNode(frame, box, {
        ...(width === 'hug' && { width: box.width }),
        ...(height === 'hug' && { height: box.height }),
      }),
    }),
    ...childrenOf(document, frame.id).flatMap((child) => {
      const rect = rectOf(child.id)
      return rect && child.position === 'flow' ? update(child, leaveLayout(child, rect, box)) : []
    }),
  ]
}

/** The ways a node can get one of its sides, given where it is. */
export function sizingOptions(document: DesignDocument, node: DesignNode): Sizing[] {
  const canHug = node.type === 'text' || (node.type === 'frame' && node.layout !== undefined)
  const canFill = node.position === 'flow' && frameOf(document, node.parentId)?.layout !== undefined
  return ['fixed', ...(canHug ? (['hug'] as const) : []), ...(canFill ? (['fill'] as const) : [])]
}

/** Changes how a node gets one of its sides, along with anything that cannot stay as it was. */
export function setSizing(
  document: DesignDocument,
  node: DesignNode,
  side: Side,
  sizing: Sizing,
  rectOf: RectOf,
): Operation[] {
  const rect = rectOf(node.id)
  if (!rect || node.sizing[side] === sizing) return []
  if (sizing === 'fixed') return update(node, resizeNode(node, rect, { [side]: rect[side] }))

  const next = { ...node.sizing, [side]: sizing }
  const own =
    node.type === 'text' && side === 'width'
      ? update(node, { sizing: next, wrap: sizing !== 'hug' })
      : update(node, { sizing: next })
  return [...own, ...releaseOthers(document, node, side, sizing, rectOf)]
}

/** A parent cannot hug a child that fills it, so one of the two becomes fixed. */
function releaseOthers(
  document: DesignDocument,
  node: DesignNode,
  side: Side,
  sizing: Sizing,
  rectOf: RectOf,
): Operation[] {
  const fix = (other: DesignNode): Operation[] => {
    const rect = rectOf(other.id)
    return rect ? update(other, resizeNode(other, rect, { [side]: rect[side] })) : []
  }
  if (sizing === 'hug') {
    if (node.type !== 'frame' || !node.layout || !isAlong(node.layout, side)) return []
    return childrenOf(document, node.id)
      .filter((child) => child.position === 'flow' && child.sizing[side] === 'fill')
      .flatMap(fix)
  }
  const parent = frameOf(document, node.parentId)
  if (!parent?.layout || parent.sizing[side] !== 'hug') return []
  const hasOthersToHug = childrenOf(document, parent.id).some(
    (child) => child.id !== node.id && child.position === 'flow' && child.sizing[side] !== 'fill',
  )
  return isAlong(parent.layout, side) || !hasOthersToHug ? fix(parent) : []
}

function isAlong(layout: Layout, side: Side): boolean {
  return (layout.direction === 'row') === (side === 'width')
}
