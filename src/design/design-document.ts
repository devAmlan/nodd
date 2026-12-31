import type { DesignNode, FrameNode } from './design-node'
import { orderKeys } from './order-key'

/** Never changed in place. An edit makes a new one that shares every part it did not touch. */
export type DesignDocument = {
  nodes: ReadonlyMap<string, DesignNode>
  /** Children back to front, by parent ID. The key null holds the top level. */
  children: ReadonlyMap<string | null, readonly DesignNode[]>
}

const NO_CHILDREN: readonly DesignNode[] = []

export function createDocument(list: Iterable<DesignNode>): DesignDocument {
  const nodes = new Map<string, DesignNode>()
  const children = new Map<string | null, DesignNode[]>()
  for (const node of list) {
    nodes.set(node.id, node)
    const siblings = children.get(node.parentId)
    if (siblings) siblings.push(node)
    else children.set(node.parentId, [node])
  }
  for (const siblings of children.values()) siblings.sort(byOrder)
  return { nodes, children }
}

/** Compares by character code, which localeCompare would not. */
export function byOrder(a: DesignNode, b: DesignNode): number {
  return a.order < b.order ? -1 : a.order > b.order ? 1 : 0
}

export function childrenOf(document: DesignDocument, id: string | null): readonly DesignNode[] {
  return document.children.get(id) ?? NO_CHILDREN
}

export function frameOf(document: DesignDocument, id: string | null): FrameNode | null {
  const node = id === null ? undefined : document.nodes.get(id)
  return node?.type === 'frame' ? node : null
}

/** From the top level down to the node itself. */
export function pathTo(document: DesignDocument, id: string): DesignNode[] {
  const path: DesignNode[] = []
  let node = document.nodes.get(id)
  while (node) {
    path.unshift(node)
    node = node.parentId === null ? undefined : document.nodes.get(node.parentId)
  }
  return path
}

/** The node and everything inside it, parents before children. */
export function subtreeOf(document: DesignDocument, id: string): DesignNode[] {
  const node = document.nodes.get(id)
  if (!node) return []
  return [node, ...childrenOf(document, id).flatMap((child) => subtreeOf(document, child.id))]
}

/** Drops nodes that sit inside another one in the list, and sorts the rest back to front. */
export function topmost(document: DesignDocument, ids: readonly string[]): DesignNode[] {
  const chosen = new Set(ids)
  return ids
    .flatMap((id) => document.nodes.get(id) ?? [])
    .filter((node) => !pathTo(document, node.id).some(({ id }) => id !== node.id && chosen.has(id)))
    .sort((a, b) => (a.parentId === b.parentId ? byOrder(a, b) : 0))
}

/** Prepares imported nodes for editing: fresh order keys, with room between them. */
export function normalizeNodes(nodes: DesignNode[]): DesignNode[] {
  const { children } = createDocument(nodes)
  return [...children.entries()].flatMap(([, siblings]) => {
    // Imported siblings can share a key, which would leave no room between them.
    const keys = orderKeys(siblings.length)
    return siblings.map((node, index) => ({
      ...node,
      order: keys[index] ?? node.order,
    }))
  })
}
