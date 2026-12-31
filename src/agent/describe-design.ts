import { childrenOf, pathTo, subtreeOf, type DesignDocument } from '../design/design-document'
import type { DesignNode, Paint } from '../design/design-node'
import type { Measured } from './measured'

const MAX_LINES = 200
const MAX_WORDS = 160

/** A layer and what is inside it, one line each, in as few words as a model can work with. */
export function describeTree(
  document: DesignDocument,
  measured: Measured,
  id: string | null,
  depth: number,
): string {
  const lines: string[] = []
  let left = 0
  const add = (node: DesignNode, level: number) => {
    if (lines.length >= MAX_LINES) {
      left += 1
      return
    }
    const children = childrenOf(document, node.id)
    const isOpen = level < depth
    const hidden = isOpen ? 0 : subtreeOf(document, node.id).length - 1
    lines.push(
      '  '.repeat(level) +
        describeNode(document, measured, node) +
        (hidden > 0 ? ` (${hidden} more inside)` : ''),
    )
    if (isOpen) for (const child of children) add(child, level + 1)
  }
  const roots = id === null ? childrenOf(document, null) : [document.nodes.get(id)]
  for (const root of roots) if (root) add(root, 0)
  if (left > 0) lines.push(`(${left} more layers not listed. Read a smaller part.)`)
  return lines.join('\n')
}

/** One line, such as: 12:3 text "Title" 200x32 at 16,20 font Inter 700 24/32 #18201b "Hello". */
export function describeNode(document: DesignDocument, measured: Measured, node: DesignNode): string {
  const box = measured.get(node.id)?.rect ?? node
  const round = Math.round
  const parts = [node.id, node.type, JSON.stringify(node.name), `${round(box.width)}x${round(box.height)}`]
  if (node.position === 'absolute') parts.push(`at ${round(node.x)},${round(node.y)}`)
  for (const side of ['width', 'height'] as const) {
    if (node.sizing[side] !== 'fixed') parts.push(`${side}:${node.sizing[side]}`)
  }
  if (node.opacity < 1) parts.push(`opacity ${node.opacity}`)
  if (node.shadows.length > 0) parts.push('shadow')
  switch (node.type) {
    case 'text': {
      const style = node.runs[0]?.style
      const words = node.runs.map(({ text }) => text).join('')
      if (style) {
        const { fontFamily, fontWeight, fontSize, lineHeight, color } = style
        parts.push(`font ${fontFamily} ${fontWeight} ${fontSize}/${round(lineHeight)} ${color}`)
      }
      if (node.align !== 'left') parts.push(node.align)
      const isMixed = node.runs.some((run) => JSON.stringify(run.style) !== JSON.stringify(style))
      if (isMixed) parts.push('mixed styles')
      parts.push(
        JSON.stringify(words.length > MAX_WORDS ? `${words.slice(0, MAX_WORDS)}…` : words),
      )
      break
    }
    case 'vector': {
      const fills = node.paths.flatMap((path) => path.fills)
      parts.push(...describeFills(fills.slice(0, 1)))
      break
    }
    default: {
      parts.push(...describeFills(node.fills))
      if (node.border) parts.push(`border ${node.border.width} ${node.border.color}`)
      if (node.type !== 'ellipse' && node.radius.some((radius) => radius > 0)) {
        parts.push(`radius ${[...new Set(node.radius)].map(round).join(',')}`)
      }
      if (node.type === 'frame' && node.layout) {
        const { direction, gap, padding, justify, align } = node.layout
        parts.push(`layout:${direction} gap ${round(gap)}`)
        if (padding.some((side) => side > 0)) parts.push(`padding ${padding.map(round).join(',')}`)
        if (justify !== 'start') parts.push(`justify ${justify}`)
        if (align !== 'start') parts.push(`align ${align}`)
      }
    }
  }
  if (isInside(document, node)) parts.push('in layout')
  return parts.join(' ')
}

function isInside(document: DesignDocument, { position, parentId }: DesignNode): boolean {
  const parent = parentId === null ? undefined : document.nodes.get(parentId)
  return position === 'flow' && parent?.type === 'frame' && parent.layout !== undefined
}

function describeFills(fills: readonly Paint[]): string[] {
  return fills.map((fill) => (fill.type === 'solid' ? `fill ${fill.color}` : `fill ${fill.type}`))
}

type Search = { query?: string | null; type?: string | null; inside?: string | null }

export function findNodes(
  document: DesignDocument,
  measured: Measured,
  { query, type, inside }: Search,
): string {
  const words = query?.trim().toLowerCase() ?? ''
  const all = inside ? subtreeOf(document, inside).slice(1) : [...document.nodes.values()]
  const found = all.filter((node) => {
    if (type && node.type !== type) return false
    const text = node.type === 'text' ? node.runs.map((run) => run.text).join('') : ''
    return `${node.name}\n${text}`.toLowerCase().includes(words)
  })
  if (found.length === 0) return 'Nothing found.'
  const lines = found.slice(0, 40).map((node) => {
    const around = pathTo(document, node.id).slice(0, -1).slice(-3)
    const path = around.map(({ id, name }) => `${name} [${id}]`).join(' > ')
    return `${describeNode(document, measured, node)}${path && ` | in ${path}`}`
  })
  if (found.length > 40) lines.push(`(${found.length - 40} more. Search for something narrower.)`)
  return lines.join('\n')
}
