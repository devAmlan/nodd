import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { DesignSourceContext, useChildren } from '../canvas/design-source'
import { loadFonts } from '../canvas/load-fonts'
import { useImageUrls } from '../canvas/use-image-urls'
import { createDocument } from '../design/design-document'
import type { StoredDesign } from '../storage/design-storage'
import { Canvas } from './canvas'
import { createEditActions } from './edit-actions'
import { EditorContext, useEditorState, type Editor } from './editor-context'
import { EditorHeader } from './editor-header'
import { createEditorStore } from './editor-store'
import { createGeometry } from './geometry'
import { LayerPanel } from './layer-panel'
import { PropertiesPanel } from './properties-panel'
import { ReviewPanel } from './review-panel'
import { Toolbar } from './toolbar'
import { useAutosave } from './use-autosave'
import { useShortcuts } from './use-shortcuts'
import { zoomToFit } from './viewport'

export function EditorScreen({ design }: { design: StoredDesign }) {
  const [store] = useState(() => createEditorStore(createDocument(design.nodes)))
  const canvas = useRef<HTMLDivElement>(null)
  const editor = useMemo<Editor>(() => {
    const geometry = createGeometry(store, canvas)
    return { store, geometry, actions: createEditActions(store, geometry) }
  }, [store])
  const imageUrls = useImageUrls(design.images)
  const source = useMemo(
    () => ({
      subscribe: store.subscribe,
      getDocument: () => store.getState().document,
      imageUrls,
    }),
    [store, imageUrls],
  )
  return (
    <EditorContext value={editor}>
      <DesignSourceContext value={source}>
        <p className="grid h-dvh place-items-center p-8 text-center text-balance md:hidden">
          Editing needs a wider screen. Open this design on a computer.
        </p>
        <div className="hidden h-dvh flex-col md:flex">
          <EditorLayout editor={editor} design={design} />
        </div>
      </DesignSourceContext>
    </EditorContext>
  )
}

function EditorLayout({ editor, design }: { editor: Editor; design: StoredDesign }) {
  const [name, setName] = useState(design.name)
  const { status, retry } = useAutosave(design.id, name, editor.store)
  const review = useEditorState('review')
  const isEmpty = useChildren(null).length === 0
  useShortcuts()
  useDesignFonts()
  useLayoutEffect(() => zoomToFit(editor), [editor])

  return (
    <>
      <EditorHeader name={name} status={status} onRename={setName} onRetry={() => void retry()} />
      <div className="flex min-h-0 flex-1 gap-2 px-2.5 pb-2.5">
        <aside aria-label="Layers" className="w-56 shrink-0 overflow-y-auto p-1 lg:w-60">
          {isEmpty ? (
            <p className="px-2 py-1 text-sm text-muted">Layers you add show up here.</p>
          ) : (
            <LayerPanel />
          )}
        </aside>
        <main className="relative min-w-0 flex-1 overflow-hidden rounded-sheet bg-canvas">
          <Canvas />
          {isEmpty && (
            <p className="pointer-events-none absolute inset-0 grid place-items-center p-8 text-center text-muted">
              Choose the frame tool below, then drag here to draw one.
            </p>
          )}
          {review?.view !== 'after' && <Toolbar />}
        </main>
        <aside
          aria-label={review ? 'Review and properties' : 'Properties'}
          className="w-64 shrink-0 overflow-y-auto rounded-sheet bg-sheet lg:w-72"
        >
          {review && <ReviewPanel review={review} />}
          {review?.view !== 'after' && <PropertiesPanel />}
        </aside>
      </div>
    </>
  )
}

/** Fetches a font as soon as some text uses it. Fonts already asked for are not fetched again. */
function useDesignFonts() {
  const saved = useEditorState('saved')
  const draft = useEditorState('review')?.draft
  useEffect(() => {
    void loadFonts([...saved.nodes.values(), ...(draft?.nodes.values() ?? [])])
  }, [saved, draft])
}
