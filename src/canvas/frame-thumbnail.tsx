import { useEffect, useMemo, useState } from 'react'
import { createDocument } from '../design/design-document'
import type { ImportedFrame } from '../fig/fig-worker'
import type { FigFrame } from '../fig/list-pages'
import type { FrameLoader } from '../frame-loader'
import { Icon } from '../ui/icon'
import { createStaticSource, DesignSourceContext } from './design-source'
import { NodeView } from './node-view'
import { useImageUrls } from './use-image-urls'

const WIDTH = 72
const HEIGHT = 54

/** A small drawing of a frame. Only drawn while on screen, since a file can hold hundreds. */
export function FrameThumbnail({ frame, loader }: { frame: FigFrame; loader: FrameLoader }) {
  const [box, setBox] = useState<HTMLSpanElement | null>(null)
  const isVisible = useIsVisible(box)
  const [drawing, setDrawing] = useState<ImportedFrame | null>(null)

  useEffect(() => {
    if (!isVisible) return
    const controller = new AbortController()
    void loader.loadInTurn(frame.id, controller.signal).then((result) => {
      if (!controller.signal.aborted && result?.status === 'converted') setDrawing(result.frame)
    })
    return () => controller.abort()
  }, [isVisible, loader, frame.id])

  return (
    <span
      ref={setBox}
      aria-hidden="true"
      inert
      style={{ width: WIDTH, height: HEIGHT }}
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-canvas text-muted ring ring-line"
    >
      {isVisible && drawing ? <Drawing frame={drawing} /> : <Icon name={frame.kind} />}
    </span>
  )
}

function Drawing({ frame }: { frame: ImportedFrame }) {
  const imageUrls = useImageUrls(frame.images)
  const source = useMemo(
    () => createStaticSource(createDocument(frame.nodes), imageUrls),
    [frame.nodes, imageUrls],
  )
  const root = frame.nodes[0]
  if (!root) return null
  // Fits the width and shows the top, because a whole long page would be an unreadable sliver.
  const scale = Math.min(WIDTH / root.width, 1)
  return (
    <span
      className="absolute block origin-top-left"
      style={{
        width: root.width,
        height: root.height,
        left: (WIDTH - root.width * scale) / 2,
        top: Math.max((HEIGHT - root.height * scale) / 2, 0),
        // Not zoom, which would stop text shrinking below the browser's smallest font size.
        transform: `scale(${scale})`,
      }}
    >
      <DesignSourceContext value={source}>
        <NodeView id={root.id} />
      </DesignSourceContext>
    </span>
  )
}

function useIsVisible(element: HTMLElement | null): boolean {
  const [isVisible, setIsVisible] = useState(false)
  useEffect(() => {
    if (!element) return
    const observer = new IntersectionObserver((entries) => {
      setIsVisible(entries.at(-1)?.isIntersecting ?? false)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])
  return isVisible
}
