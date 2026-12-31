import { useNavigate } from '@tanstack/react-router'
import { useRef, useState, type DragEvent } from 'react'
import logoUrl from '../assets/logo-light.svg'
import { FramePreview } from './canvas/frame-preview'
import { checkFigFile, formatSize } from './fig/fig-file'
import { createFigReader, type FigReader } from './fig/fig-reader'
import type { ImportedFrame } from './fig/fig-worker'
import type { FigPage } from './fig/list-pages'
import { FrameList } from './frame-list'
import { createFrameLoader, type FrameLoader, type LoadedFrame } from './frame-loader'
import { ImportReview, type Review } from './import-review'
import { joinPages } from './join-pages'
import { StartView } from './start-view'
import { createDesign, type DesignSummary } from './storage/design-storage'
import { Button } from './ui/button'
import { FileButton } from './ui/file-button'

type ImportState =
  | { status: 'idle' }
  | { status: 'reading'; file: File }
  | {
      status: 'ready'
      file: File
      pages: FigPage[]
      loader: FrameLoader
      /** The frame shown in the preview. */
      selection: Selection | null
      /** The frames to open together. */
      pickedIds: ReadonlySet<string>
      /** Set once frames are converted, until they are opened. */
      review: Review | null
    }
  | { status: 'failed'; message: string }

type Selection = { frameId: string } & ({ status: 'converting' } | LoadedFrame)

const NOT_SAVED =
  'The design could not be saved in this browser. Check that it has free space and is not in private mode.'

export function ImportScreen({ designs }: { designs: DesignSummary[] }) {
  const navigate = useNavigate()
  const [isConverting, setIsConverting] = useState(false)
  const [isOpening, setIsOpening] = useState(false)
  const [openingError, setOpeningError] = useState<string | null>(null)
  const [state, setState] = useState<ImportState>({ status: 'idle' })
  const [isDragging, setIsDragging] = useState(false)
  const currentReader = useRef<FigReader | null>(null)

  /** Saves a design first and then edits it, so that nothing is lost if the page closes. */
  async function openInEditor(name: string, design?: Pick<ImportedFrame, 'nodes' | 'images'>) {
    setIsOpening(true)
    setOpeningError(null)
    try {
      const designId = await createDesign(name, design?.nodes ?? [], design?.images)
      currentReader.current?.close()
      await navigate({ to: '/design/$designId', params: { designId } })
    } catch {
      setOpeningError(NOT_SAVED)
      setIsOpening(false)
    }
  }

  /** Converts the frames, then shows what changed on the way before they are opened. */
  async function reviewFrames(frameIds: ReadonlySet<string>) {
    if (state.status !== 'ready') return
    const { file, pages, loader } = state
    const pickedPages = pages.map(({ frames }) => frames.filter(({ id }) => frameIds.has(id)))
    setIsConverting(true)
    setOpeningError(null)
    const results = await Promise.all(
      pickedPages.map((page) =>
        Promise.all(page.map(async (listed) => ({ listed, result: await loader.load(listed.id) }))),
      ),
    )
    const [only, ...others] = pickedPages.flat()
    const name = only && others.length === 0 ? only.name : file.name.replace(/\.fig$/i, '')
    setState((current) => {
      // Ignores the result if another file was chosen in the meantime.
      if (current.status !== 'ready' || current.loader !== loader) return current
      return { ...current, review: { name, pages: results } }
    })
    setIsConverting(false)
  }

  function closeReview() {
    setOpeningError(null)
    setState((current) => (current.status === 'ready' ? { ...current, review: null } : current))
  }

  function handlePickFrames(frameIds: string[], isPicked: boolean) {
    setOpeningError(null)
    setState((current) => {
      if (current.status !== 'ready') return current
      const pickedIds = new Set(current.pickedIds)
      for (const id of frameIds) {
        if (isPicked) pickedIds.add(id)
        else pickedIds.delete(id)
      }
      return { ...current, pickedIds }
    })
  }

  async function handlePick(file: File) {
    setIsConverting(false)
    setIsOpening(false)
    setOpeningError(null)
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
      const { pages } = response
      const loader = createFrameLoader(reader)
      setState({
        status: 'ready',
        file,
        pages,
        loader,
        selection: null,
        pickedIds: new Set(),
        review: null,
      })
      const firstFrame = pages.flatMap((page) => page.frames)[0]
      if (firstFrame) await showFrame(loader, firstFrame.id)
    } else if (response.type === 'failed') {
      reader.close()
      setState({ status: 'failed', message: response.message })
    }
  }

  async function showFrame(loader: FrameLoader, frameId: string) {
    const select = (selection: Selection) =>
      setState((current) => {
        // Ignores a result that arrives after another file or frame was chosen.
        if (current.status !== 'ready' || current.loader !== loader) return current
        const isStale = current.selection?.frameId !== frameId
        if (isStale && selection.status !== 'converting') return current
        return { ...current, selection }
      })

    select({ frameId, status: 'converting' })
    select({ frameId, ...(await loader.load(frameId)) })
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

  const review = state.status === 'ready' ? state.review : null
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
        {state.status === 'ready' && !review && (
          <nav
            aria-label="Pages and frames"
            className="flex max-h-72 shrink-0 flex-col md:max-h-none md:w-72"
          >
            <div className="min-h-0 flex-1 overflow-y-auto p-1">
              <FrameList
                pages={state.pages}
                loader={state.loader}
                shownId={state.selection?.frameId ?? null}
                pickedIds={state.pickedIds}
                onShow={(frameId) => void showFrame(state.loader, frameId)}
                onPick={handlePickFrames}
              />
            </div>
            {state.pickedIds.size > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 pt-2.5 pb-1">
                <button
                  type="button"
                  disabled={isConverting}
                  onClick={() => handlePickFrames([...state.pickedIds], false)}
                  className="h-9 cursor-pointer rounded-full px-3 text-sm font-medium text-muted hover:bg-chrome-deep hover:text-ink disabled:cursor-default disabled:opacity-50"
                >
                  Clear
                </button>
                <Button onClick={() => void reviewFrames(state.pickedIds)} disabled={isConverting}>
                  {isConverting
                    ? 'Converting…'
                    : state.pickedIds.size === 1
                      ? 'Edit 1 frame'
                      : `Edit ${state.pickedIds.size} frames`}
                </Button>
              </div>
            )}
          </nav>
        )}
        <main
          className={`min-h-0 min-w-0 flex-1 rounded-sheet bg-sheet transition-shadow duration-150 ease-out ${state.status === 'ready' ? '' : 'overflow-y-auto'} ${isDragging && state.status === 'ready' ? 'ring-2 ring-nod' : ''}`}
        >
          {review ? (
            <ImportReview
              review={review}
              isOpening={isOpening}
              error={openingError}
              onBack={closeReview}
              onOpen={(frames) => void openInEditor(review.name, joinPages(frames))}
            />
          ) : state.status === 'ready' ? (
            <SelectionView
              selection={state.selection}
              isConverting={isConverting}
              onEdit={
                state.pickedIds.size > 0
                  ? null
                  : (frameId) => void reviewFrames(new Set([frameId]))
              }
            />
          ) : (
            <StartView
              readingName={state.status === 'reading' ? state.file.name : null}
              error={state.status === 'failed' ? state.message : openingError}
              designs={designs}
              isOpening={isOpening}
              onStartBlank={() => void openInEditor('Untitled')}
              isDragging={isDragging}
              onPick={handlePick}
            />
          )}
        </main>
      </div>
    </div>
  )
}

type SelectionViewProps = {
  selection: Selection | null
  isConverting: boolean
  onEdit: ((frameId: string) => void) | null
}

function SelectionView({ selection, isConverting, onEdit }: SelectionViewProps) {
  if (selection?.status === 'converted') {
    return (
      <FramePreview
        key={selection.frameId}
        frame={selection.frame}
        missingFonts={selection.missingFonts}
        isConverting={isConverting}
        onEdit={onEdit && (() => onEdit(selection.frameId))}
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
