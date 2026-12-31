import { childrenOf, type DesignDocument } from '../design/design-document'
import { applyOperations, type Operation } from '../design/operations'
import { createProposal } from '../design/proposal'
import { findProblems, type Problem } from './find-problems'
import type { Measured } from './measured'

export type LabelledChange = { label: string; operations: readonly Operation[] }

/** Shows a document on the canvas, and returns what its layers measure once it is drawn. */
export type Draw = (document: DesignDocument) => Promise<Measured>

export type Draft = Awaited<ReturnType<typeof startDraft>>

/** A copy of the design that the AI works on. The design itself never changes here. */
export async function startDraft(base: DesignDocument, draw: Draw) {
  let document = base
  let measured = await draw(base)
  let changes: LabelledChange[] = []
  const baseProblems = problemsIn(base, measured)
  let problems = baseProblems

  return {
    /** What was already wrong before the AI did anything. */
    baseProblems,
    getProblems: (): readonly Problem[] => problems,
    getDocument: () => document,
    getMeasured: () => measured,
    getChanges: (): readonly LabelledChange[] => changes,
    rectOf: (id: string) => measured.get(id)?.rect ?? null,

    /** Applies all of the operations, or throws and changes nothing. */
    async write(label: string, operations: readonly Operation[]) {
      if (operations.length === 0) return
      const next = applyOperations(document, operations)
      changes = addChange(base, changes, { label, operations })
      document = next
      measured = await draw(next)
      problems = problemsIn(next, measured)
    },
  }
}

function problemsIn(document: DesignDocument, measured: Measured): Problem[] {
  return childrenOf(document, null).flatMap(({ id }) => findProblems(document, measured, id))
}

/** Adds to the change with the same label, unless what came in between has to happen first. */
function addChange(
  base: DesignDocument,
  changes: readonly LabelledChange[],
  added: LabelledChange,
): LabelledChange[] {
  const index = changes.findLastIndex(({ label }) => label === added.label)
  if (index !== -1) {
    const joined = changes.map((change, at) =>
      at === index
        ? { ...change, operations: [...change.operations, ...added.operations] }
        : change,
    )
    if (index === changes.length - 1 || fits(base, joined)) return joined
  }
  return [...changes, added]
}

function fits(base: DesignDocument, changes: readonly LabelledChange[]): boolean {
  try {
    createProposal(base, '', changes)
    return true
  } catch {
    return false
  }
}
