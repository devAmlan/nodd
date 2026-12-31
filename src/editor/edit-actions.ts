import {
  childrenOf,
  frameOf,
  pathTo,
  subtreeOf,
  topmost,
  type DesignDocument,
} from '../design/design-document'
import type { DesignNode } from '../design/design-node'
import { update, type Operation } from '../design/operations'
import { addLayout, removeLayout } from './auto-layout'
import type { EditorStore } from './editor-store'
import type { Geometry } from './geometry'
import { ordersAt, placeNodes } from './place-nodes'

export type EditActions = ReturnType<typeof createEditActions>

/** The edits that have a shortcut or a button. Each one is a single undo step. */
export function createEditActions(store: EditorStore, geometry: Geometry) {
  const selected = () => {
    const { document, selection } = store.getState()
    return topmost(document, selection)
  }

  return {
    remove() {
      const { document } = store.getState()
      const nodes = selected()
      store.commit(
        nodes.map(({ id }): Operation => ({ op: 'delete', nodes: subtreeOf(document, id) })),
        { select: [] },
      )
    },

    duplicate() {
      const { document } = store.getState()
      const copies = selected().map((node) => copyOf(document, node, geometry))
      // Each copy is worked out from the same document, so two copies never share a place.
      store.commit(copies.flat(), {
        select: copies.flatMap(([first]) => (first?.op === 'create' ? [first.node.id] : [])),
      })
    },

    /** Moves layers by a step. Inside a layout, that swaps them with the layer next to them. */
    nudge(x: number, y: number) {
      const { document } = store.getState()
      const nodes = selected()
      const operations = nodes.flatMap((node): Operation[] => {
        const layout = frameOf(document, node.parentId)?.layout
        if (!layout || node.position === 'absolute') {
          return update(node, { x: node.x + x, y: node.y + y })
        }
        const step = Math.sign(layout.direction === 'row' ? x : y)
        return nodes.length === 1 ? shift(document, node, step, 'flow') : []
      })
      store.commit(operations, { mergeKey: `nudge ${nodes.map(({ id }) => id).join()}` })
    },

    /** Moves a layer one step towards the front (1) or the back (-1). */
    restack(step: 1 | -1) {
      const { document } = store.getState()
      const [node, ...others] = selected()
      if (node && others.length === 0) store.commit(shift(document, node, step, 'any'))
    },

    toggleLayout() {
      const { document } = store.getState()
      store.commit(
        selected().flatMap((node) => {
          if (node.type !== 'frame') return []
          const change = node.layout ? removeLayout : addLayout
          return change(document, node, geometry.worldRect)
        }),
      )
    },

    selectSiblings() {
      const { document, selection } = store.getState()
      const first = document.nodes.get(selection[0] ?? '')
      const roots = childrenOf(document, null)
      // With nothing chosen in a design of one frame, the layers in that frame are what is meant.
      const parentId = first ? first.parentId : roots.length === 1 ? (roots[0]?.id ?? null) : null
      store.select(childrenOf(document, parentId).map(({ id }) => id))
    },

    selectParent() {
      const { document, selection } = store.getState()
      const parentId = document.nodes.get(selection[0] ?? '')?.parentId
      store.select(parentId ? [parentId] : [])
    },

    selectChildren() {
      const { document, selection } = store.getState()
      const children = selection.flatMap((id) => childrenOf(document, id))
      if (children.length > 0) store.select(children.map(({ id }) => id))
    },

    rename(id: string, name: string) {
      const node = store.getState().document.nodes.get(id)
      if (node && name.trim()) store.commit(update(node, { name: name.trim() }))
    },

    /** Moves the selected layers to a spot in the tree, chosen in the layers panel. */
    moveTo(ids: readonly string[], parentId: string | null, beforeId: string | null) {
      const { document } = store.getState()
      const nodes = topmost(document, ids)
      const inside = parentId === null ? [] : pathTo(document, parentId)
      if (nodes.some(({ id }) => inside.some((above) => above.id === id))) return
      store.commit(placeNodes(document, nodes, { parentId, beforeId }, geometry.worldRect))
    },
  }
}

function shift(
  document: DesignDocument,
  node: DesignNode,
  step: number,
  among: 'flow' | 'any',
): Operation[] {
  const siblings = childrenOf(document, node.parentId).filter(
    (sibling) => among === 'any' || sibling.position === 'flow',
  )
  const index = siblings.findIndex(({ id }) => id === node.id)
  if (step === 0 || !siblings[index + step]) return []
  // Going forwards means landing behind the layer after the next one.
  const beforeId = siblings[step > 0 ? index + 2 : index - 1]?.id ?? null
  return placeNodes(document, [node], { parentId: node.parentId, beforeId }, () => null)
}

function copyOf(document: DesignDocument, node: DesignNode, geometry: Geometry): Operation[] {
  const siblings = childrenOf(document, node.parentId)
  const next = siblings[siblings.findIndex(({ id }) => id === node.id) + 1]
  const [order] = ordersAt(document, { parentId: node.parentId, beforeId: next?.id ?? null }, 1)
  // A whole screen goes beside the original, not on top of it.
  const beside = node.parentId === null && node.type === 'frame'
  const offset = beside
    ? { x: (geometry.worldRect(node.id)?.width ?? node.width) + 40, y: 0 }
    : { x: 10, y: 10 }

  const tree = subtreeOf(document, node.id)
  const newIds = new Map(tree.map(({ id }) => [id, crypto.randomUUID()]))
  return tree.map((source): Operation => {
    const id = newIds.get(source.id) ?? crypto.randomUUID()
    const copy = { ...source, id }
    if (source.id !== node.id) {
      return { op: 'create', node: { ...copy, parentId: newIds.get(source.parentId ?? '') ?? null } }
    }
    return {
      op: 'create',
      node: { ...copy, order: order ?? node.order, x: node.x + offset.x, y: node.y + offset.y },
    }
  })
}
