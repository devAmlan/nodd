import { childrenOf, frameOf, type DesignDocument } from '../design/design-document'
import type { DesignNode, Layout } from '../design/design-node'
import { update, type NodePatch, type Operation } from '../design/operations'
import { orderBetween } from '../design/order-key'
import { tidy, type Point, type Rect } from './geometry'

/** A spot in the tree: in a parent, just behind one of its children, or in front of them all. */
export type Spot = { parentId: string | null; beforeId: string | null }

type RectOf = (id: string) => Rect | null

/** Order keys for new or moved children, in order, that fit into a spot. */
export function ordersAt(
  document: DesignDocument,
  { parentId, beforeId }: Spot,
  count: number,
  moving: ReadonlySet<string> = new Set(),
): string[] {
  const siblings = childrenOf(document, parentId).filter(({ id }) => !moving.has(id))
  const found = siblings.findIndex(({ id }) => id === beforeId)
  const index = found === -1 ? siblings.length : found
  const after = siblings[index]?.order ?? null
  let before = siblings[index - 1]?.order ?? null
  return Array.from({ length: count }, () => (before = orderBetween(before, after)))
}

/** Moves nodes to a spot. They stay where they are on screen, unless a layout now places them. */
export function placeNodes(
  document: DesignDocument,
  moving: readonly DesignNode[],
  spot: Spot,
  rectOf: RectOf,
): Operation[] {
  const { parentId } = spot
  const ids = new Set(moving.map(({ id }) => id))
  const orders = ordersAt(document, spot, moving.length, ids)
  const layout = frameOf(document, parentId)?.layout ?? null
  const corner = parentId === null ? null : rectOf(parentId)
  return moving.flatMap((node, index): Operation[] => {
    const to = { parentId, order: orders[index] ?? node.order }
    const from = { parentId: node.parentId, order: node.order }
    const isSameParent = node.parentId === parentId
    if (isSameParent && isInPlace(document, node, spot, ids)) return []
    const rect = rectOf(node.id)
    const move: Operation = { op: 'move', id: node.id, from, to }
    if (isSameParent || !rect) return [move]
    return [move, ...update(node, enterParent(node, layout, rect, corner))]
  })
}

function isInPlace(
  document: DesignDocument,
  node: DesignNode,
  { parentId, beforeId }: Spot,
  moving: ReadonlySet<string>,
): boolean {
  if (moving.size > 1) return false
  const siblings = childrenOf(document, parentId)
  const next = siblings[siblings.findIndex(({ id }) => id === node.id) + 1]
  return beforeId === node.id || (next?.id ?? null) === beforeId
}

function enterParent(
  node: DesignNode,
  layout: Layout | null,
  rect: Rect,
  corner: Point | null,
): NodePatch {
  return layout ? { position: 'flow' } : leaveLayout(node, rect, corner)
}

/** Keeps a node where it is on screen once no layout places it any more. */
export function leaveLayout(node: DesignNode, rect: Rect, corner: Point | null): NodePatch {
  const { width, height } = node.sizing
  return {
    position: 'absolute',
    x: tidy(rect.x - (corner?.x ?? 0)),
    y: tidy(rect.y - (corner?.y ?? 0)),
    // Only a layout has space to fill.
    ...(width === 'fill' && { width: rect.width }),
    ...(height === 'fill' && { height: rect.height }),
    sizing: {
      width: width === 'fill' ? 'fixed' : width,
      height: height === 'fill' ? 'fixed' : height,
    },
  }
}

/** Finds which child of a layout a point comes before, or null for the end. */
export function spotInLayout(
  document: DesignDocument,
  parentId: string,
  layout: Layout,
  point: Point,
  rectOf: RectOf,
  moving: ReadonlySet<string>,
): Spot {
  const isRow = layout.direction === 'row'
  const next = childrenOf(document, parentId).find((child) => {
    if (child.position !== 'flow' || moving.has(child.id)) return false
    const rect = rectOf(child.id)
    if (!rect) return false
    const isPastCentre = isRow
      ? point.x < rect.x + rect.width / 2
      : point.y < rect.y + rect.height / 2
    if (!layout.wrap) return isPastCentre
    // Children are on several lines, so an earlier line comes first whatever the position on it.
    const [at, start, end] = isRow
      ? [point.y, rect.y, rect.y + rect.height]
      : [point.x, rect.x, rect.x + rect.width]
    return at < start || (at <= end && isPastCentre)
  })
  return { parentId, beforeId: next?.id ?? null }
}
