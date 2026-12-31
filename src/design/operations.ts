import type { DesignNode } from './design-node'
import { byOrder, childrenOf, pathTo, type DesignDocument } from './design-document'
import { nodeSchema } from './design-schema'

/** Where a node sits in the tree. */
export type Place = { parentId: string | null; order: string }

/** Some fields of a node. A field set to undefined is one the node does not have. */
export type NodeFields = Readonly<Record<string, unknown>>

/** One edit to the design. Each holds enough of the old state to reverse itself. */
export type Operation =
  | { op: 'create'; node: DesignNode }
  | { op: 'update'; id: string; before: NodeFields; after: NodeFields }
  | { op: 'move'; id: string; from: Place; to: Place }
  /** Holds everything inside the deleted node too, parents before children. */
  | { op: 'delete'; nodes: DesignNode[] }

type FieldsOf<T> = T extends DesignNode
  ? Partial<Omit<T, 'id' | 'type' | 'parentId' | 'order'>>
  : never
export type NodePatch<T extends DesignNode = DesignNode> = FieldsOf<T>

/** Only a move may change the place of a node, and nothing may change its ID or type. */
const FIXED_FIELDS = ['id', 'type', 'parentId', 'order']

/** Builds an update, or nothing if it would change nothing. */
export function update<T extends DesignNode>(node: T, patch: NodePatch<T>): Operation[] {
  const current = new Map<string, unknown>(Object.entries(node))
  const changed = Object.entries(patch).filter(([field, value]) => !isSame(current.get(field), value))
  if (changed.length === 0) return []
  return [
    {
      op: 'update',
      id: node.id,
      before: Object.fromEntries(changed.map(([field]) => [field, current.get(field)])),
      after: Object.fromEntries(changed),
    },
  ]
}

export function isSame(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b)
}

/** Applies all of the operations, or throws and changes nothing. */
export function applyOperations(
  document: DesignDocument,
  operations: readonly Operation[],
): DesignDocument {
  if (operations.length === 0) return document
  const nodes = new Map(document.nodes)
  /** Child IDs of every parent whose list of children has to be rebuilt. */
  const rebuilt = new Map<string | null, Set<string>>()
  const membersOf = (parentId: string | null) => {
    let members = rebuilt.get(parentId)
    if (!members) {
      members = new Set(childrenOf(document, parentId).map(({ id }) => id))
      rebuilt.set(parentId, members)
    }
    return members
  }
  const get = (id: string) => {
    const node = nodes.get(id)
    if (!node) throw new Error(`There is no layer with the ID ${id}.`)
    return node
  }
  const checkParent = (parentId: string | null) => {
    if (parentId !== null && get(parentId).type !== 'frame') {
      throw new Error('Only a frame can hold other layers.')
    }
  }

  for (const operation of operations) {
    switch (operation.op) {
      case 'create': {
        const { node } = operation
        if (nodes.has(node.id)) throw new Error(`The ID ${node.id} is already used.`)
        checkParent(node.parentId)
        nodes.set(node.id, checkNode(node))
        membersOf(node.parentId).add(node.id)
        break
      }
      case 'update': {
        const node = get(operation.id)
        const fixed = FIXED_FIELDS.find((field) => field in operation.after)
        if (fixed) throw new Error(`An update cannot change ${fixed}.`)
        const fields = Object.entries({ ...node, ...operation.after })
        // A missing field and an undefined one must end up the same, so that undo is exact.
        nodes.set(
          node.id,
          checkNode(Object.fromEntries(fields.filter(([, value]) => value !== undefined))),
        )
        membersOf(node.parentId)
        break
      }
      case 'move': {
        const node = get(operation.id)
        const { parentId, order } = operation.to
        checkParent(parentId)
        for (let above = parentId; above !== null; above = get(above).parentId) {
          if (above === node.id) throw new Error('A layer cannot be moved inside itself.')
        }
        membersOf(node.parentId).delete(node.id)
        membersOf(parentId).add(node.id)
        nodes.set(node.id, { ...node, parentId, order })
        break
      }
      case 'delete':
        for (const { id } of operation.nodes) {
          membersOf(get(id).parentId).delete(id)
          membersOf(id)
          nodes.delete(id)
        }
        break
    }
  }

  const children = new Map(document.children)
  for (const [parentId, members] of rebuilt) {
    if (parentId !== null && !nodes.has(parentId)) {
      if ([...members].some((id) => nodes.has(id))) {
        throw new Error('Deleting a layer must also delete what is inside it.')
      }
      children.delete(parentId)
    } else if (members.size === 0) {
      children.delete(parentId)
    } else {
      children.set(parentId, [...members].map(get).sort(byOrder))
    }
  }
  return { nodes, children }
}

function checkNode(value: unknown): DesignNode {
  if (isDesignNode(value)) return value
  const issue = nodeSchema.safeParse(value).error?.issues[0]
  throw new Error(`Invalid layer: ${issue?.path.join('.')} ${issue?.message}`)
}

/** Keeps the original object, so the parts an edit did not touch are still the same objects. */
function isDesignNode(value: unknown): value is DesignNode {
  return nodeSchema.safeParse(value).success
}

/** The operations that put everything back. */
export function invertOperations(operations: readonly Operation[]): Operation[] {
  return operations.toReversed().flatMap((operation): Operation[] => {
    switch (operation.op) {
      case 'create':
        return [{ op: 'delete', nodes: [operation.node] }]
      case 'update':
        return [{ ...operation, before: operation.after, after: operation.before }]
      case 'move':
        return [{ ...operation, from: operation.to, to: operation.from }]
      case 'delete':
        return operation.nodes.map((node) => ({ op: 'create', node }))
    }
  })
}

/** Whether the node or anything around it is rotated, flipped or skewed. */
export function isTurned(document: DesignDocument, id: string): boolean {
  return pathTo(document, id).some(({ transform }) => transform !== undefined)
}
