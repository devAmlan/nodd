import { useEffect, useMemo, useRef, useState } from 'react'
import { createDocument } from '../design/design-document'
import type { ImportedFrame } from '../fig/fig-worker'
import { Button } from '../ui/button'
import { Icon } from '../ui/icon'
import { Segmented } from '../ui/segmented'
import { createStaticSource, DesignSourceContext } from './design-source'
import { ImportReport } from './import-report'
import { NodeView } from './node-view'
import { useImageUrls } from './use-image-urls'

type Zoom = 'fit' | '50' | '100'

const ZOOM_OPTIONS: { value: Zoom; label: string }[] = [
  { value: 'fit', label: 'Fit' },
  { value: '50', label: '50%' },
  { value: '100', label: '100%' },
]

type FramePreviewProps = {
  frame: ImportedFrame
  missingFonts: string[]
  isOpening: boolean
  error: string | null
  /** Left out while several frames are being picked, which has its own button. */
  onEdit: (() => void) | null
}

export function FramePreview(props: FramePreviewProps) {
  const { frame, missingFonts, isOpening, error, onEdit } = props
  const [zoom, setZoom] = useState<Zoom>('fit')
  const [isReportOpen, setIsReportOpen] = useState(false)
  const imageUrls = useImageUrls(frame.images)
  const source = useMemo(
    () => createStaticSource(createDocument(frame.nodes), imageUrls),
    [frame.nodes, imageUrls],
  )
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  const availableWidth = useContentWidth(scroller)
  const reportButton = useRef<HTMLButtonElement>(null)
  const root = frame.nodes[0]
  if (!root) return <p className="p-8 text-muted">This frame is empty.</p>

  const issues = [
    ...frame.issues,
    ...(missingFonts.length > 0
      ? [{ message: 'Fonts not on Google Fonts, so another font may show.', layers: missingFonts }]
      : []),
  ]
  const scale = zoom === 'fit' ? Math.min(availableWidth / root.width, 1) : Number(zoom) / 100
  return (
    <section aria-label={root.name} className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 pr-3 pl-6">
        <h1 className="min-w-0 basis-full truncate font-medium sm:flex-1 sm:basis-0" title={root.name}>
          {root.name}
        </h1>
        {issues.length === 0 ? (
          <p className="text-sm text-muted">Everything was converted</p>
        ) : (
          <button
            ref={reportButton}
            type="button"
            aria-expanded={isReportOpen}
            onClick={() => setIsReportOpen(!isReportOpen)}
            className="flex h-8 cursor-pointer items-center gap-2 rounded-full px-3 text-sm font-medium text-muted transition-[background-color,color,transform] duration-150 ease-out hover:bg-chrome hover:text-ink active:scale-[0.97] max-sm:-ml-3 aria-expanded:bg-chrome aria-expanded:text-ink"
          >
            <Icon name="report" />
            {issues.length === 1 ? '1 difference' : `${issues.length} differences`}
          </button>
        )}
        <Segmented label="Zoom" options={ZOOM_OPTIONS} value={zoom} onChange={setZoom} />
        {onEdit && (
          <Button onClick={onEdit} disabled={isOpening}>
            Edit this frame
          </Button>
        )}
        {error && (
          <p role="alert" className="basis-full py-1 text-sm text-alert-ink">
            {error}
          </p>
        )}
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={setScroller}
          tabIndex={0}
          role="group"
          aria-label="Preview"
          className="h-full overflow-auto rounded-b-sheet bg-canvas [scrollbar-gutter:stable] p-4 -outline-offset-2 sm:p-8"
        >
          {scale > 0 && (
            <div
              className="relative mx-auto shadow-design"
              style={{ width: root.width, height: root.height, zoom: scale }}
            >
              <DesignSourceContext value={source}>
                <NodeView id={root.id} />
              </DesignSourceContext>
            </div>
          )}
        </div>
        {isReportOpen && (
          <ImportReport
            issues={issues}
            onClose={() => {
              setIsReportOpen(false)
              reportButton.current?.focus()
            }}
          />
        )}
      </div>
    </section>
  )
}

/** The width inside an element's padding, kept up to date as it resizes. */
function useContentWidth(element: HTMLElement | null): number {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])
  return width
}
