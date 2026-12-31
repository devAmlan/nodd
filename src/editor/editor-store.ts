import type { DesignDocument } from '../design/design-document'
import { applyOperations, invertOperations, type Operation } from '../design/operations'

export type Tool = 'select' | 'hand' | 'frame' | 'rect' | 'ellipse' | 'text'

/** Where the design sits on screen: its origin in pixels from the canvas corner, and the zoom. */
export type Viewport = { x: number; y: number; scale: number }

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
  canUndo: boolean
  canRedo: boolean
}

type HistoryEntry = {
  operations: Operation[]
  selectionBefore: readonly string[]
  selectionAfter: readonly string[]
  mergeKey: string | null
  time: number
}

type CommitOptions = {
  select?: readonly string[]
  /** Quick repeats with the same key, such as dragging through colours, undo as one step. */
  mergeKey?: string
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
      set({ document: applyOperations(state.saved, operations) })
    },

    cancelPreview() {
      if (state.document !== state.saved) set({ document: state.saved })
    },

    commit(operations: Operation[], { select, mergeKey }: CommitOptions = {}) {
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
        })
        if (past.length > MAX_HISTORY) past = past.slice(-MAX_HISTORY)
      }
      future = []
      set({ document: saved, saved, selection: selectionAfter })
    },

    undo() {
      const entry = past.pop()
      if (!entry) return
      future.push(entry)
      stopMerging()
      const saved = applyOperations(state.saved, invertOperations(entry.operations))
      set({ document: saved, saved, selection: entry.selectionBefore })
    },

    redo() {
      const entry = future.pop()
      if (!entry) return
      past.push(entry)
      stopMerging()
      const saved = applyOperations(state.saved, entry.operations)
      set({ document: saved, saved, selection: entry.selectionAfter })
    },

    select(selection: readonly string[]) {
      set({ selection })
    },

    setTool(tool: Tool) {
      set({ tool })
    },

    setViewport(viewport: Viewport) {
      set({ viewport })
    },

    setTyping(typing: EditorState['typing']) {
      set({ typing })
    },
  }
}
