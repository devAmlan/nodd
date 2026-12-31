import { childrenOf, pathTo, type DesignDocument } from '../design/design-document'
import type { DesignNode, TextNode } from '../design/design-node'

/**
 * Chooses what a click selects. The first click takes a layer directly inside a screen, and
 * layers next to the current selection stay within reach. Double-clicking goes deeper.
 */
export function pickNode(
  document: DesignDocument,
  hitId: string,
  selection: readonly string[],
): DesignNode | null {
  const path = pathTo(document, hitId)
  const [root, first] = path
  const open = new Set(
    selection.flatMap((id) => pathTo(document, id).slice(1).map(({ parentId }) => parentId)),
  )
  const nearby = path.findLast(({ parentId }) => parentId !== null && open.has(parentId))
  return nearby ?? first ?? root ?? null
}

/** One level further into the layer under the pointer than the current selection. */
export function pickDeeper(
  document: DesignDocument,
  hitId: string,
  selection: readonly string[],
): DesignNode | null {
  const path = pathTo(document, hitId)
  const current = path.findLastIndex(({ id }) => selection.includes(id))
  return path[current + 1] ?? path.at(-1) ?? null
}

/** The text under the pointer, however deep it is. Layers with nothing painted do not cover it. */
export function pickText(document: DesignDocument, hitIds: readonly string[]): TextNode | null {
  for (const id of hitIds) {
    const node = document.nodes.get(id)
    if (node?.type === 'text') return node
    if (!node || !isSeeThrough(node)) return null
  }
  return null
}

/** Such as a ring drawn around a word, or a blurred glow laid over it. */
function isSeeThrough(node: DesignNode): boolean {
  return node.type === 'vector' || node.layerBlur !== undefined || !('fills' in node) || node.fills.length === 0
}

/** A screen with layers in it is mostly background, so dragging across it selects layers. */
export function isBackground(document: DesignDocument, node: DesignNode): boolean {
  return (
    node.parentId === null && node.type === 'frame' && childrenOf(document, node.id).length > 0
  )
}
