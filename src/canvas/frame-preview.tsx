import { useEffect, useMemo, useRef, useState } from 'react'
import type { DesignNode } from '../design/design-node'
import type { ImportedFrame } from '../fig/fig-worker'
import { Icon } from '../ui/icon'
import { Segmented } from '../ui/segmented'
import { ImportReport } from './import-report'
import { NodeView } from './node-view'

type Zoom = 'fit' | '50' | '100'

const ZOOM_OPTIONS: { value: Zoom; label: string }[] = [
  { value: 'fit', label: 'Fit' },
  { value: '50', label: '50%' },
  { value: '100', label: '100%' },
]

type FramePreviewProps = {
  frame: ImportedFrame
  missingFonts: string[]
}

export function FramePreview({ frame, missingFonts }: FramePreviewProps) {
  const [zoom, setZoom] = useState<Zoom>('fit')
  const [isReportOpen, setIsReportOpen] = useState(false)
  const imageUrls = useImageUrls(frame.images)
  const childrenOf = useMemo(() => groupChildren(frame.nodes), [frame.nodes])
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
              <NodeView node={root} childrenOf={childrenOf} imageUrls={imageUrls} />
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

function useImageUrls(images: Map<string, Blob>): Map<string, string> {
  const [urls, setUrls] = useState(() => new Map<string, string>())
  useEffect(() => {
    const created = new Map([...images].map(([id, blob]) => [id, URL.createObjectURL(blob)]))
    setUrls(created)
    return () => {
      for (const url of created.values()) URL.revokeObjectURL(url)
    }
  }, [images])
  return urls
}

function groupChildren(nodes: DesignNode[]): Map<string, DesignNode[]> {
  const childrenOf = new Map<string, DesignNode[]>()
  for (const node of nodes) {
    if (node.parentId === null) continue
    const siblings = childrenOf.get(node.parentId)
    if (siblings) siblings.push(node)
    else childrenOf.set(node.parentId, [node])
  }
  for (const siblings of childrenOf.values()) {
    siblings.sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0))
  }
  return childrenOf
}
