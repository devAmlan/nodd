import { useRef, useState, type DragEvent } from 'react'
import logoUrl from '../assets/logo-light.svg'
import { FramePreview } from './canvas/frame-preview'
import { loadFonts } from './canvas/load-fonts'
import { checkFigFile, formatSize } from './fig/fig-file'
import { createFigReader, type FigReader } from './fig/fig-reader'
import type { ImportedFrame } from './fig/fig-worker'
import type { FigPage } from './fig/list-pages'
import { FrameList } from './frame-list'
import { StartView } from './start-view'
import { FileButton } from './ui/file-button'

type ImportState =
  | { status: 'idle' }
  | { status: 'reading'; file: File }
  | { status: 'ready'; file: File; pages: FigPage[]; selection: Selection | null }
  | { status: 'failed'; message: string }

type Selection = { frameId: string } & (
  | { status: 'converting' }
  | { status: 'converted'; frame: ImportedFrame; missingFonts: string[] }
  | { status: 'failed'; message: string }
)

export function App() {
  const [state, setState] = useState<ImportState>({ status: 'idle' })
  const [isDragging, setIsDragging] = useState(false)
  const currentReader = useRef<FigReader | null>(null)

  async function handlePick(file: File) {
    // A newer pick replaces the last file, even one that is still being read.
    currentReader.current?.close()
    currentReader.current = null
    const problem = checkFigFile(file)
    if (problem) {
      setState({ status: 'failed', message: problem })
      return
    }

    const reader = createFigReader()
    currentReader.current = reader
    setState({ status: 'reading', file })
    const response = await reader.send({ type: 'open', file })
    if (response.type === 'opened') {
      setState({ status: 'ready', file, pages: response.pages, selection: null })
      const firstFrame = response.pages.flatMap((page) => page.frames)[0]
      if (firstFrame) await handleSelect(firstFrame.id)
    } else if (response.type === 'failed') {
      reader.close()
      setState({ status: 'failed', message: response.message })
    }
  }

  async function handleSelect(frameId: string) {
    const reader = currentReader.current
    if (!reader) return
    const select = (selection: Selection) =>
      setState((current) => {
        // Ignores a result that arrives after another file or frame was chosen.
        if (current.status !== 'ready' || currentReader.current !== reader) return current
        const isStale = current.selection?.frameId !== frameId
        if (isStale && selection.status !== 'converting') return current
        return { ...current, selection }
      })

    select({ frameId, status: 'converting' })
    const response = await reader.send({ type: 'convert', frameId })
    if (response.type === 'converted') {
      const missingFonts = await loadFonts(response.frame.nodes)
      select({ frameId, status: 'converted', frame: response.frame, missingFonts })
    } else if (response.type === 'failed') {
      select({ frameId, status: 'failed', message: response.message })
    }
  }

  function handleDragOver(event: DragEvent) {
    if (!event.dataTransfer.types.includes('Files')) return
    // Without this, the browser would leave the page and open the file itself.
    event.preventDefault()
    setIsDragging(true)
  }

  function handleDragLeave(event: DragEvent) {
    // Moving between elements inside the page also fires this, so check it really left.
    const target = event.relatedTarget
    if (!(target instanceof Node && event.currentTarget.contains(target))) setIsDragging(false)
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault()
    setIsDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) void handlePick(file)
  }

  return (
    <div
      className="flex h-dvh flex-col"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <header className="flex h-16 shrink-0 items-center gap-4 px-5">
        <img src={logoUrl} alt="Nodd" className="h-7 md:w-60 md:object-contain md:object-left" />
        {state.status === 'ready' && (
          <div className="ml-auto flex min-w-0 items-center gap-1 rounded-full bg-chrome-deep/60 p-1 pl-4 md:mx-auto">
            <span className="truncate text-sm font-medium" title={state.file.name}>
              {state.file.name}
            </span>
            <span className="hidden px-1 text-sm whitespace-nowrap text-muted tabular-nums sm:inline">
              {formatSize(state.file.size)}
            </span>
            <FileButton label="Replace" look="quiet" onPick={handlePick} />
          </div>
        )}
        {/* Balances the logo, so the file name sits in the middle. */}
        <div className="hidden w-60 shrink-[2] lg:block" />
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-2 px-2.5 pb-2.5 md:flex-row">
        {state.status === 'ready' && (
          <nav
            aria-label="Pages and frames"
            className="max-h-44 shrink-0 overflow-y-auto p-1 md:max-h-none md:w-64"
          >
            <FrameList
              pages={state.pages}
              selectedId={state.selection?.frameId ?? null}
              onSelect={handleSelect}
            />
          </nav>
        )}
        <main
          className={`min-h-0 min-w-0 flex-1 rounded-sheet bg-sheet transition-shadow duration-200 ease-out ${state.status === 'ready' ? '' : 'overflow-y-auto'} ${isDragging && state.status === 'ready' ? 'shadow-halo-strong' : ''}`}
        >
          {state.status === 'ready' ? (
            <SelectionView selection={state.selection} />
          ) : (
            <StartView
              readingName={state.status === 'reading' ? state.file.name : null}
              error={state.status === 'failed' ? state.message : null}
              isDragging={isDragging}
              onPick={handlePick}
            />
          )}
        </main>
      </div>
    </div>
  )
}

function SelectionView({ selection }: { selection: Selection | null }) {
  if (selection?.status === 'converted') {
    return (
      <FramePreview
        key={selection.frameId}
        frame={selection.frame}
        missingFonts={selection.missingFonts}
      />
    )
  }
  return (
    <div className="grid h-full place-items-center p-8 text-center text-muted">
      {selection?.status === 'failed' ? (
        <p role="alert">{selection.message}</p>
      ) : (
        <p role="status">{selection ? 'Converting the frame…' : 'This file has no frames to open.'}</p>
      )}
    </div>
  )
}
