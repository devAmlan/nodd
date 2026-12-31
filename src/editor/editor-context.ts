import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react'
import type { EditActions } from './edit-actions'
import type { EditorState, EditorStore } from './editor-store'
import type { Geometry, Rect } from './geometry'

export type Editor = { store: EditorStore; geometry: Geometry; actions: EditActions }

export const EditorContext = createContext<Editor | null>(null)

export function useEditor(): Editor {
  const editor = use(EditorContext)
  if (!editor) throw new Error('This can only be used inside the editor.')
  return editor
}

/** Reads one part of the editor's state, and redraws only when that part changes. */
export function useEditorState<K extends keyof EditorState>(key: K): EditorState[K] {
  const { store } = useEditor()
  return useSyncExternalStore(
    store.subscribe,
    useCallback(() => store.getState()[key], [store, key]),
  )
}

export type NodeRect = { id: string; rect: Rect }

/** Where nodes really are, measured after each change to the page. */
export function useNodeRects(ids: readonly string[]): NodeRect[] {
  const { geometry } = useEditor()
  const document = useEditorState('document')
  const [rects, setRects] = useState<NodeRect[]>([])

  const measure = useCallback(() => {
    const next = ids.flatMap((id) => {
      const rect = geometry.worldRect(id)
      return rect ? [{ id, rect }] : []
    })
    setRects((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next))
  }, [geometry, ids])

  useLayoutEffect(measure, [measure, document])

  // Typing, and fonts that arrive late, change sizes without changing the document.
  useEffect(() => {
    const observer = new ResizeObserver(measure)
    for (const id of ids) {
      const element = geometry.elementOf(id)
      if (element) observer.observe(element)
    }
    window.document.fonts.addEventListener('loadingdone', measure)
    return () => {
      observer.disconnect()
      window.document.fonts.removeEventListener('loadingdone', measure)
    }
  }, [geometry, ids, measure, document])

  return rects
}
