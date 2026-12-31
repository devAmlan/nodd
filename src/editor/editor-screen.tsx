import { Link } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import logoUrl from '../../assets/logo-light.svg'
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
import { SidePanel } from './side-panel'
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
        <div className="workspace-tint hidden h-dvh md:flex">
          <EditorLayout editor={editor} design={design} />
        </div>
      </DesignSourceContext>
    </EditorContext>
  )
}

function EditorLayout({ editor, design }: { editor: Editor; design: StoredDesign }) {
  const [name, setName] = useState(design.name)
  const { status, retry } = useAutosave(design.id, name, editor.store)
  const isEmpty = useChildren(null).length === 0
  useShortcuts()
  useDesignFonts()
  useLayoutEffect(() => zoomToFit(editor), [editor])

  return (
    <>
      <aside aria-label="Layers" className="flex w-52 shrink-0 flex-col lg:w-60">
        <div className="flex h-16 shrink-0 items-center px-5">
          <Link to="/" className="rounded-lg" aria-label="Nodd, all designs">
            <img src={logoUrl} alt="" className="h-6" />
          </Link>
        </div>
        {isEmpty ? (
          <p className="px-5 text-ui text-muted">Layers you add show up here.</p>
        ) : (
          <LayerPanel />
        )}
      </aside>
      <div className="my-2 mr-2 flex min-w-0 flex-1 overflow-hidden rounded-workspace bg-sheet ring ring-ink/8">
        <div className="flex min-w-0 flex-1 flex-col">
          <EditorHeader
            name={name}
            status={status}
            onRename={setName}
            onRetry={() => void retry()}
          />
          <main className="relative min-h-0 flex-1 overflow-hidden bg-canvas">
            <Canvas />
            {isEmpty && (
              <p className="pointer-events-none absolute inset-0 m-auto grid max-w-xs place-items-center p-6 text-center text-sm text-balance text-muted">
                Choose the frame tool below and drag here to draw one, or ask for a design in the
                chat.
              </p>
            )}
            <Toolbar />
          </main>
        </div>
        <SidePanel />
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
