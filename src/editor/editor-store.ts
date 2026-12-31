import type { DesignDocument } from '../design/design-document'
import { applyOperations, invertOperations, type Operation } from '../design/operations'
import {
  decide,
  resolveProposal,
  withDependents,
  withNeeded,
  type Change,
  type Proposal,
  type ResolvedProposal,
} from '../design/proposal'

export type Tool = 'select' | 'hand' | 'frame' | 'rect' | 'ellipse' | 'text'

/** Where the design sits on screen: its origin in pixels from the canvas corner, and the zoom. */
export type Viewport = { x: number; y: number; scale: number }

/** Suggested changes that are waiting for the user, or have just been decided. */
export type Review = ResolvedProposal & {
  proposal: Proposal
  /** Before shows the user's own design. After adds the suggestions, and can only be looked at. */
  view: ReviewView
}

export type ReviewView = 'before' | 'after'

export type SidePanel = 'chat' | 'design'

export type EditorState = {
  /** What is on screen, including an edit that is still being made. */
  document: DesignDocument
  /** The same without the unfinished edit. This is what gets saved. */
  saved: DesignDocument
  selection: readonly string[]
  tool: Tool
  viewport: Viewport
  /** The text being typed in. A new one is only added to the design once it has some text. */
  typing: { id: string; isNew: boolean } | null
  review: Review | null
  /** What the AI is working on right now, shown instead of the design until it is done. */
  aiDraft: DesignDocument | null
  /** What the right side shows. */
  sidePanel: SidePanel
  canUndo: boolean
  canRedo: boolean
}

type HistoryEntry = {
  operations: Operation[]
  selectionBefore: readonly string[]
  selectionAfter: readonly string[]
  mergeKey: string | null
  time: number
  /** The suggested changes that this step accepted. */
  accepted: readonly string[]
}

type CommitOptions = {
  select?: readonly string[]
  /** Quick repeats with the same key, such as dragging through colours, undo as one step. */
  mergeKey?: string
}

/** Whether the canvas shows suggestions, which nobody can edit until they are accepted. */
export function isLocked({ review, aiDraft }: EditorState): boolean {
  return aiDraft !== null || review?.view === 'after'
}

export type EditorStore = ReturnType<typeof createEditorStore>

const MERGE_WITHIN = 1000
const MAX_HISTORY = 500

export function createEditorStore(document: DesignDocument) {
  let state: EditorState = {
    document,
    saved: document,
    selection: [],
    tool: 'select',
    viewport: { x: 0, y: 0, scale: 1 },
    typing: null,
    review: null,
    aiDraft: null,
    sidePanel: 'chat',
    canUndo: false,
    canRedo: false,
  }
  let past: HistoryEntry[] = []
  let future: HistoryEntry[] = []
  const listeners = new Set<() => void>()

  function set(changes: Partial<EditorState>) {
    const next = { ...state, ...changes, canUndo: past.length > 0, canRedo: future.length > 0 }
    // A selected layer can disappear in any edit, including an undo.
    if (next.selection.some((id) => !next.document.nodes.has(id))) {
      next.selection = next.selection.filter((id) => next.document.nodes.has(id))
    }
    state = next
    for (const listener of listeners) listener()
  }

  /** Changes the design, and works out again which suggestions still fit it. */
  function setSaved(
    saved: DesignDocument,
    selection: readonly string[],
    proposal = state.review?.proposal,
  ) {
    const review = proposal ? reviewOf(saved, proposal, state.review?.view ?? 'after') : null
    set({ saved, review, document: visible(saved, review), selection })
  }

  function reviewOf(saved: DesignDocument, proposal: Proposal, view: ReviewView): Review {
    const resolved = resolveProposal(saved, proposal)
    // With nothing left to look at, the user goes back to a design they can edit.
    const isPending = [...resolved.statuses.values()].includes('pending')
    return { proposal, ...resolved, view: isPending ? view : 'before' }
  }

  function visible(saved: DesignDocument, review: Review | null): DesignDocument {
    return review?.view === 'after' ? review.draft : saved
  }

  function pendingAmong(changes: readonly Change[]): Change[] {
    return changes.filter(({ id }) => state.review?.statuses.get(id) === 'pending')
  }

  /** Makes the next edit a separate undo step, even if it has the same merge key. */
  function stopMerging() {
    const last = past.at(-1)
    if (last) last.mergeKey = null
  }

  return {
    getState: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    /** Shows an edit without adding it to the design. Each preview replaces the last one. */
    preview(operations: Operation[]) {
      if (isLocked(state)) return
      set({ document: applyOperations(state.saved, operations) })
    },

    cancelPreview() {
      const document = state.aiDraft ?? visible(state.saved, state.review)
      if (state.document !== document) set({ document })
    },

    commit(operations: Operation[], { select, mergeKey }: CommitOptions = {}) {
      if (isLocked(state)) return
      if (operations.length === 0) {
        set({ document: state.saved, selection: select ?? state.selection })
        return
      }
      const saved = applyOperations(state.saved, operations)
      const selectionAfter = select ?? state.selection
      const now = Date.now()
      const last = past.at(-1)
      if (last && mergeKey && last.mergeKey === mergeKey && now - last.time < MERGE_WITHIN) {
        last.operations.push(...operations)
        last.selectionAfter = selectionAfter
        last.time = now
      } else {
        past.push({
          operations: [...operations],
          selectionBefore: state.selection,
          selectionAfter,
          mergeKey: mergeKey ?? null,
          time: now,
          accepted: [],
        })
        if (past.length > MAX_HISTORY) past = past.slice(-MAX_HISTORY)
      }
      future = []
      setSaved(saved, selectionAfter)
    },

    undo() {
      // The AI's edits build on the design as it was when they started.
      if (state.aiDraft) return
      const entry = past.pop()
      if (!entry) return
      future.push(entry)
      stopMerging()
      const saved = applyOperations(state.saved, invertOperations(entry.operations))
      const proposal = state.review?.proposal
      setSaved(saved, entry.selectionBefore, proposal && decide(proposal, entry.accepted, 'pending'))
    },

    redo() {
      if (state.aiDraft) return
      const entry = future.pop()
      if (!entry) return
      past.push(entry)
      stopMerging()
      const saved = applyOperations(state.saved, entry.operations)
      const proposal = state.review?.proposal
      setSaved(saved, entry.selectionAfter, proposal && decide(proposal, entry.accepted, 'accepted'))
    },

    select(selection: readonly string[]) {
      set({ selection })
    },

    setSidePanel(sidePanel: SidePanel) {
      set({ sidePanel })
    },

    setTool(tool: Tool) {
      if (isLocked(state) && tool !== 'select' && tool !== 'hand') return
      set({ tool })
    },

    setViewport(viewport: Viewport) {
      set({ viewport })
    },

    setTyping(typing: EditorState['typing']) {
      if (typing && isLocked(state)) return
      set({ typing })
    },

    /** Shows what the AI has so far. Nobody can edit the design in the meantime. */
    showAiDraft(aiDraft: DesignDocument) {
      set({ aiDraft, document: aiDraft, review: null, typing: null, tool: 'select' })
    },

    /** Goes back to the user's own design. */
    hideAiDraft() {
      if (state.aiDraft) set({ aiDraft: null, document: visible(state.saved, state.review) })
    },

    /** Starts a review. The design itself does not change. */
    propose(proposal: Proposal) {
      // Switching the canvas under someone who is typing or dragging would lose what they are doing.
      const isBusy = state.typing !== null || state.document !== visible(state.saved, state.review)
      const review = reviewOf(state.saved, proposal, isBusy ? 'before' : 'after')
      if (isBusy) set({ review })
      else set({ review, document: visible(state.saved, review), tool: 'select' })
    },

    setReviewView(view: ReviewView) {
      if (!state.review) return
      const review = { ...state.review, view }
      set({ review, document: visible(state.saved, review), tool: 'select' })
    },

    /** Accepts changes as one undo step, along with any others they build on. */
    accept(ids: readonly string[]) {
      const proposal = state.review?.proposal
      if (!proposal) return
      const changes = pendingAmong(withNeeded(proposal, ids))
      if (changes.length === 0) return
      const operations = changes.flatMap((change) => change.operations)
      const saved = applyOperations(state.saved, operations)
      const accepted = changes.map(({ id }) => id)
      stopMerging()
      past.push({
        operations,
        selectionBefore: state.selection,
        selectionAfter: state.selection,
        mergeKey: null,
        time: Date.now(),
        accepted,
      })
      if (past.length > MAX_HISTORY) past = past.slice(-MAX_HISTORY)
      future = []
      setSaved(saved, state.selection, decide(proposal, accepted, 'accepted'))
    },

    /** Rejects changes, along with any others that build on them. */
    reject(ids: readonly string[]) {
      const proposal = state.review?.proposal
      if (!proposal) return
      const rejected = pendingAmong(withDependents(proposal, ids)).map(({ id }) => id)
      setSaved(state.saved, state.selection, decide(proposal, rejected, 'rejected'))
    },

    closeReview() {
      set({ review: null, document: state.saved })
    },
  }
}
