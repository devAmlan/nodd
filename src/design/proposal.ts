import { frameOf, type DesignDocument } from './design-document'
import { applyOperations, isSame, type Operation } from './operations'

/** Edits suggested by the AI. Nothing in it reaches the design until the user accepts it. */
export type Proposal = { prompt: string; changes: readonly Change[] }

/** Edits that only make sense together, under a label such as "Highlight the middle plan". */
export type Change = {
  id: string
  label: string
  operations: readonly Operation[]
  /** The earlier changes that this one builds on, directly or through another change. */
  dependsOn: readonly string[]
  decision: Decision
}

export type Decision = 'pending' | 'accepted' | 'rejected'

/** Outdated means the design has moved on, so the change no longer fits. */
export type ChangeStatus = Decision | 'outdated'

/** A proposal compared with the design as it is now. */
export type ResolvedProposal = {
  /** The design with every change that can still be accepted. */
  draft: DesignDocument
  statuses: ReadonlyMap<string, ChangeStatus>
}

/** Throws if a change does not fit on top of the ones before it. */
export function createProposal(
  document: DesignDocument,
  prompt: string,
  changes: readonly { label: string; operations: readonly Operation[] }[],
): Proposal {
  let draft = document
  const made: Change[] = []
  const history: { change: Change; writes: ReadonlySet<string> }[] = []
  for (const { label, operations } of changes) {
    const next = applyIfCurrent(draft, operations)
    if (!next) throw new Error(`The change “${label}” does not fit the design.`)
    const { reads, writes } = traceOperations(draft, operations)
    const needed = history.filter((earlier) => [...reads].some((key) => earlier.writes.has(key)))
    const change: Change = {
      id: crypto.randomUUID(),
      label,
      operations,
      dependsOn: [...new Set(needed.flatMap(({ change }) => [...change.dependsOn, change.id]))],
      decision: 'pending',
    }
    made.push(change)
    history.push({ change, writes })
    draft = next
  }
  return { prompt, changes: made }
}

export function resolveProposal(document: DesignDocument, proposal: Proposal): ResolvedProposal {
  let draft = document
  const statuses = new Map<string, ChangeStatus>()
  for (const { id, operations, dependsOn, decision } of proposal.changes) {
    if (decision !== 'pending') {
      statuses.set(id, decision)
      continue
    }
    const isSupported = dependsOn.every((other) => {
      const status = statuses.get(other)
      return status === 'pending' || status === 'accepted'
    })
    const next = isSupported ? applyIfCurrent(draft, operations) : null
    statuses.set(id, next ? 'pending' : 'outdated')
    if (next) draft = next
  }
  return { draft, statuses }
}

/** Everything that has to be accepted along with these changes, in the order to apply it. */
export function withNeeded(proposal: Proposal, ids: readonly string[]): Change[] {
  const wanted = new Set(
    proposal.changes.flatMap(({ id, dependsOn }) => (ids.includes(id) ? [id, ...dependsOn] : [])),
  )
  return proposal.changes.filter(({ id, decision }) => wanted.has(id) && decision === 'pending')
}

/** Everything that has to be rejected along with these changes. */
export function withDependents(proposal: Proposal, ids: readonly string[]): Change[] {
  return proposal.changes.filter(
    ({ id, dependsOn, decision }) =>
      decision === 'pending' && (ids.includes(id) || dependsOn.some((other) => ids.includes(other))),
  )
}

export function decide(
  proposal: Proposal,
  ids: readonly string[],
  decision: Decision,
): Proposal {
  return {
    ...proposal,
    changes: proposal.changes.map((change) =>
      ids.includes(change.id) ? { ...change, decision } : change,
    ),
  }
}

/** The layers a change touches. For something added or deleted, only the outermost layer. */
export function layersOf({ operations }: Change): string[] {
  const whole = operations.flatMap((operation) =>
    operation.op === 'create' ? [operation.node] : operation.op === 'delete' ? operation.nodes : [],
  )
  const wholeIds = new Set(whole.map(({ id }) => id))
  const outermost = whole.filter(({ parentId }) => parentId === null || !wholeIds.has(parentId))
  const altered = operations.flatMap((operation) =>
    (operation.op === 'update' || operation.op === 'move') && !wholeIds.has(operation.id)
      ? [operation.id]
      : [],
  )
  return [...new Set([...outermost.map(({ id }) => id), ...altered])]
}

/** Applies the operations, or returns null if anything they would replace has changed since. */
function applyIfCurrent(
  document: DesignDocument,
  operations: readonly Operation[],
): DesignDocument | null {
  try {
    let next = document
    for (const operation of operations) {
      if (!isCurrent(next, operation)) return null
      next = applyOperations(next, [operation])
    }
    return next
  } catch {
    // Such as a layer that has gone, or a frame that would end up inside itself.
    return null
  }
}

function isCurrent({ nodes }: DesignDocument, operation: Operation): boolean {
  switch (operation.op) {
    case 'create':
      return true
    case 'update': {
      const node = nodes.get(operation.id)
      if (!node) return false
      const fields = new Map<string, unknown>(Object.entries(node))
      return Object.entries(operation.before).every(([field, value]) =>
        isSame(fields.get(field), value),
      )
    }
    case 'move': {
      const node = nodes.get(operation.id)
      return node?.parentId === operation.from.parentId && node.order === operation.from.order
    }
    case 'delete':
      // Deleting a layer the user has just worked on would throw that work away.
      return operation.nodes.every((node) => isSame(nodes.get(node.id), node))
  }
}

/**
 * Names the parts of the design that operations rely on and alter. A change depends on an
 * earlier one when it relies on something that one altered.
 */
function traceOperations(document: DesignDocument, operations: readonly Operation[]) {
  const reads = new Set<string>()
  const writes = new Set<string>()
  const write = (key: string) => {
    reads.add(key)
    writes.add(key)
  }
  let current = document
  for (const operation of operations) {
    switch (operation.op) {
      case 'create':
        write(`exists ${operation.node.id}`)
        reads.add(`exists ${operation.node.parentId}`)
        writes.add(`inside ${operation.node.parentId}`)
        break
      case 'update':
        reads.add(`exists ${operation.id}`)
        writes.add(`any ${operation.id}`)
        for (const field of Object.keys(operation.after)) write(`field ${operation.id} ${field}`)
        break
      case 'move': {
        const { id, from, to } = operation
        reads.add(`exists ${id}`)
        reads.add(`exists ${to.parentId}`)
        write(`place ${id}`)
        writes.add(`any ${id}`)
        writes.add(`inside ${from.parentId}`)
        writes.add(`inside ${to.parentId}`)
        // The move is only possible while none of the frames around the new place are inside it.
        for (let above = frameOf(current, to.parentId); above; above = frameOf(current, above.parentId)) {
          reads.add(`place ${above.id}`)
        }
        break
      }
      case 'delete':
        for (const { id, parentId } of operation.nodes) {
          write(`exists ${id}`)
          reads.add(`any ${id}`)
          reads.add(`inside ${id}`)
          writes.add(`inside ${parentId}`)
        }
        break
    }
    current = applyOperations(current, [operation])
  }
  return { reads, writes }
}
