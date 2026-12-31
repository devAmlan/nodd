import { byOrder, childrenOf, pathTo, subtreeOf, type DesignDocument } from '../design/design-document'
import type { DesignNode, TextNode } from '../design/design-node'
import type { Rect } from '../editor/geometry'
import { groupBy } from './group-by'
import type { Measured } from './measured'

/** The key stays the same while the problem does, so that new ones can be told from old ones. */
export type Problem = { key: string; text: string }

const TINY = 11
const TOLERANCE = 2

/** Overflow, tiny text, low contrast and uneven spacing in a layer and everything inside it. */
export function findProblems(document: DesignDocument, measured: Measured, id: string): Problem[] {
  return subtreeOf(document, id).flatMap((node) => {
    const rect = measured.get(node.id)?.rect
    if (!rect) return []
    const label = `${node.id} ${JSON.stringify(node.name.slice(0, 40))}`
    const found = (kind: string, text: string): Problem => ({
      key: `${kind} ${node.id}`,
      text: `${label} ${text}`,
    })
    const problems: Problem[] = []
    if (isOutside(document, measured, node, rect)) {
      problems.push(found('overflow', `sticks out of its parent ${node.parentId}.`))
    }
    if (node.type === 'text') {
      if (measured.get(node.id)?.isTextCut) {
        problems.push(found('cut', 'has words that do not fit its box.'))
      }
      const smallest = Math.min(...node.runs.map(({ style }) => style.fontSize))
      if (smallest < TINY) problems.push(found('tiny', `has tiny text (${round(smallest)}px).`))
      const contrast = lowContrast(document, measured, node, rect)
      if (contrast) problems.push(found('contrast', contrast))
    }
    const spacing = unevenSpacing(document, measured, node)
    if (spacing) problems.push(found('spacing', spacing))
    return problems
  })
}

export function newProblems(now: readonly Problem[], before: readonly Problem[]): Problem[] {
  const known = new Set(before.map(({ key }) => key))
  return now.filter(({ key }) => !known.has(key))
}

/** Decoration often hangs over an edge on purpose, so only words and laid out layers count. */
function isOutside(
  document: DesignDocument,
  measured: Measured,
  node: DesignNode,
  rect: Rect,
): boolean {
  const parent = node.parentId === null ? undefined : document.nodes.get(node.parentId)
  const around = parent && measured.get(parent.id)?.rect
  if (parent?.type !== 'frame' || !around || (node.type !== 'text' && node.position !== 'flow')) {
    return false
  }
  return (
    rect.x < around.x - TOLERANCE ||
    rect.y < around.y - TOLERANCE ||
    rect.x + rect.width > around.x + around.width + TOLERANCE ||
    rect.y + rect.height > around.y + around.height + TOLERANCE
  )
}

function lowContrast(
  document: DesignDocument,
  measured: Measured,
  node: TextNode,
  rect: Rect,
): string | null {
  const behind = colorBehind(document, measured, node, rect)
  if (!behind) return null
  for (const { text, style } of node.runs) {
    if (!text.trim() || style.color.length > 7) continue
    const isLarge = style.fontSize >= 24 || (style.fontSize >= 18.5 && style.fontWeight >= 700)
    const needed = isLarge ? 3 : 4.5
    const ratio = contrastOf(style.color, behind)
    if (ratio < needed) {
      return `has low contrast: ${style.color} on ${behind} is ${ratio.toFixed(1)}, and needs ${needed}.`
    }
  }
  return null
}

/** The solid colour under the middle of a text, or null if it is a picture, a gradient or unclear. */
function colorBehind(
  document: DesignDocument,
  measured: Measured,
  node: TextNode,
  rect: Rect,
): string | null {
  const x = rect.x + rect.width / 2
  const y = rect.y + rect.height / 2
  // From the text outwards, each step looks at what was drawn just before.
  for (const step of pathTo(document, node.id).toReversed()) {
    const earlier = childrenOf(document, step.parentId).filter((other) => byOrder(other, step) < 0)
    const parent = step.parentId === null ? undefined : document.nodes.get(step.parentId)
    for (const layer of [...earlier.toReversed(), ...(parent ? [parent] : [])]) {
      const box = measured.get(layer.id)?.rect
      if (!box || x < box.x || y < box.y || x > box.x + box.width || y > box.y + box.height) continue
      if (!('fills' in layer)) {
        if (layer.type === 'vector') return null
        continue
      }
      // Something inside an earlier frame could be what shows, which is not worth guessing at.
      if (layer !== parent && childrenOf(document, layer.id).length > 0) return null
      const top = layer.fills.at(-1)
      if (!top) continue
      const isSolid = top.type === 'solid' && top.color.length === 7 && layer.opacity === 1
      return isSolid && !layer.blendMode && !top.blendMode ? top.color : null
    }
  }
  return null
}

function contrastOf(one: string, other: string): number {
  const [light = 0, dark = 0] = [luminance(one), luminance(other)].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}

function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/** Layers of the same size in a line, with gaps that are nearly but not quite the same. */
function unevenSpacing(
  document: DesignDocument,
  measured: Measured,
  frame: DesignNode,
): string | null {
  if (frame.type !== 'frame' || frame.layout) return null
  const rects = childrenOf(document, frame.id).flatMap(({ id, type }) => {
    const rect = measured.get(id)?.rect
    return rect && type !== 'text' ? [rect] : []
  })
  for (const [start, size, across] of [
    ['x', 'width', 'y'],
    ['y', 'height', 'x'],
  ] as const) {
    const lines = groupBy(rects, (rect) =>
      [rect[across], rect.width, rect.height].map(round).join(),
    )
    for (const line of lines.values()) {
      if (line.length < 3) continue
      const sorted = line.toSorted((a, b) => a[start] - b[start])
      const gaps = sorted.slice(1).map((rect, index) => {
        const previous = sorted[index]
        return previous ? rect[start] - previous[start] - previous[size] : 0
      })
      const spread = Math.max(...gaps) - Math.min(...gaps)
      if (spread > 1 && spread <= 8) {
        return `has uneven gaps between its layers: ${gaps.map(round).join(', ')}.`
      }
    }
  }
  return null
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}
