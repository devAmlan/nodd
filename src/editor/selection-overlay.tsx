import { useMemo } from 'react'
import { frameOf } from '../design/design-document'
import { isTurned } from '../design/operations'
import { layersOf } from '../design/proposal'
import { useChildren } from '../canvas/design-source'
import { Icon, type IconName } from '../ui/icon'
import { focusComposer } from './composer'
import { useEditor, useEditorState, useNodeRects } from './editor-context'
import type { Viewport } from './editor-store'
import { surround, type Rect } from './geometry'
import { HANDLES, handleName, type Guide, type Handle } from './use-canvas-gestures'

type SelectionOverlayProps = { guide: Guide | null; hoveredId: string | null }

/** Outlines and handles, drawn over the design at a constant size whatever the zoom. */
export function SelectionOverlay({ guide, hoveredId }: SelectionOverlayProps) {
  const selection = useEditorState('selection')
  const viewport = useEditorState('viewport')
  const document = useEditorState('document')
  const typing = useEditorState('typing')
  const rects = useNodeRects(selection)
  const hovered = useNodeRects(
    useMemo(
      () => (hoveredId && !selection.includes(hoveredId) ? [hoveredId] : []),
      [hoveredId, selection],
    ),
  )
  const review = useEditorState('review')
  const isLocked = useEditorState('aiDraft') !== null || review?.view === 'after'
  const suggested = useNodeRects(
    useMemo(
      () =>
        review
          ? review.proposal.changes
              .filter(({ id }) => review.statuses.get(id) === 'pending')
              .flatMap(layersOf)
          : [],
      [review],
    ),
  )
  const box = surround(rects.map(({ rect }) => rect))
  const [only, ...others] = selection
  const canResize =
    only !== undefined &&
    others.length === 0 &&
    !typing &&
    guide === null &&
    !isLocked &&
    !isTurned(document, only) &&
    !frameOf(document, only)?.mask

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <FrameTitles selection={selection} viewport={viewport} />
      {suggested.map(({ id, rect }, index) => (
        // Two changes can touch the same layer.
        <Outline
          key={`${id} ${index}`}
          rect={rect}
          viewport={viewport}
          className="outline-2 outline-nod outline-dashed"
        />
      ))}
      {hovered.map(({ id, rect }) => (
        <Outline key={id} rect={rect} viewport={viewport} className="outline-2 outline-nod" />
      ))}
      {rects.map(({ id, rect }) => (
        <Outline key={id} rect={rect} viewport={viewport} className="outline-1 outline-nod-ink" />
      ))}
      {box && canResize && <Handles rect={toScreen(box, viewport)} />}
      {box && !typing && guide === null && <SizeLabel box={box} viewport={viewport} hasActions={!isLocked} />}
      {guide?.type === 'marquee' && (
        <Outline
          rect={guide.rect}
          viewport={viewport}
          className="bg-nod/10 outline-1 outline-nod-ink"
        />
      )}
      {guide?.type === 'drop' && (
        <>
          {guide.target && (
            <Outline rect={guide.target} viewport={viewport} className="outline-2 outline-nod" />
          )}
          {guide.ghosts.map((rect, index) => (
            <Outline
              key={index}
              rect={rect}
              viewport={viewport}
              className="outline-1 outline-nod-ink outline-dashed"
            />
          ))}
          {guide.line && <DropLine line={toScreen(guide.line, viewport)} />}
        </>
      )}
    </div>
  )
}

function toScreen(rect: Rect, { x, y, scale }: Viewport): Rect {
  return {
    x: rect.x * scale + x,
    y: rect.y * scale + y,
    width: rect.width * scale,
    height: rect.height * scale,
  }
}

type OutlineProps = { rect: Rect; viewport: Viewport; className: string }

function Outline({ rect, viewport, className }: OutlineProps) {
  const { x, y, width, height } = toScreen(rect, viewport)
  return <div className={`absolute ${className}`} style={{ left: x, top: y, width, height }} />
}

function DropLine({ line }: { line: Rect }) {
  return (
    <div
      className="absolute -translate-1/2 rounded-full bg-nod-ink"
      style={{
        left: line.x + line.width / 2,
        top: line.y + line.height / 2,
        width: Math.max(3, line.width),
        height: Math.max(3, line.height),
      }}
    />
  )
}

const CURSORS: Record<string, string> = {
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
}

function Handles({ rect }: { rect: Rect }) {
  return HANDLES.map((handle) => {
    const name = handleName(handle)
    return handle.x !== 0 && handle.y !== 0 ? (
      <div
        key={name}
        data-handle={name}
        className="pointer-events-auto absolute size-2.5 -translate-1/2 rounded-[3px] border border-nod-ink bg-sheet"
        style={{ ...cornerPosition(handle, rect), cursor: CURSORS[name] }}
      />
    ) : (
      // The whole edge can be dragged, not just a point on it.
      <div
        key={name}
        data-handle={name}
        className="pointer-events-auto absolute"
        style={{ ...edgePosition(handle, rect), cursor: CURSORS[name] }}
      />
    )
  })
}

function cornerPosition({ x, y }: Handle, rect: Rect) {
  return {
    left: rect.x + (x === 1 ? rect.width : 0),
    top: rect.y + (y === 1 ? rect.height : 0),
  }
}

function edgePosition({ x, y }: Handle, rect: Rect) {
  const thickness = 6
  return x === 0
    ? {
        left: rect.x,
        top: rect.y + (y === 1 ? rect.height : 0) - thickness / 2,
        width: rect.width,
        height: thickness,
      }
    : {
        left: rect.x + (x === 1 ? rect.width : 0) - thickness / 2,
        top: rect.y,
        width: thickness,
        height: rect.height,
      }
}

type SizeLabelProps = { box: Rect; viewport: Viewport; hasActions: boolean }

function SizeLabel({ box, viewport, hasActions }: SizeLabelProps) {
  const { store } = useEditor()
  const { x, y, width, height } = toScreen(box, viewport)
  return (
    <div
      className="absolute flex h-7 -translate-x-1/2 items-center gap-0.5 rounded-full bg-nod-ink px-1 text-xs whitespace-nowrap text-sheet tabular-nums"
      style={{ left: x + width / 2, top: y + height + 8 }}
    >
      <span className="px-1.5">
        {Math.round(box.width)} × {Math.round(box.height)}
      </span>
      {hasActions && (
        <>
          <LabelButton icon="chat" label="Ask AI about this" onClick={() => focusComposer(store)} />
          <LabelButton
            icon="sliders"
            label="Change how it looks"
            onClick={() => store.setSidePanel('design')}
          />
        </>
      )}
    </div>
  )
}

type LabelButtonProps = { icon: IconName; label: string; onClick: () => void }

function LabelButton({ icon, label, onClick }: LabelButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      // The canvas would otherwise take this as a click on whatever is underneath.
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onClick={onClick}
      className="pointer-events-auto grid size-6 cursor-pointer place-items-center rounded-full hover:bg-sheet/20 focus-visible:outline-sheet focus-visible:-outline-offset-2"
    >
      <Icon name={icon} className="size-3.5" />
    </button>
  )
}

type FrameTitlesProps = { selection: readonly string[]; viewport: Viewport }

/** The name of each screen above it, which also selects and drags the whole screen. */
function FrameTitles({ selection, viewport }: FrameTitlesProps) {
  const roots = useChildren(null)
  const names = new Map(roots.map(({ id, type, name }) => [id, type === 'frame' ? name : null]))
  const rects = useNodeRects(useMemo(() => roots.map(({ id }) => id), [roots]))
  return rects.map(({ id, rect }) => {
    const name = names.get(id)
    const { x, y, width } = toScreen(rect, viewport)
    if (!name || width < 32) return null
    return (
      <div
        key={id}
        data-title-of={id}
        className={`pointer-events-auto absolute truncate pb-1 text-xs leading-5 ${selection.includes(id) ? 'text-nod-ink' : 'text-muted hover:text-ink'}`}
        style={{ left: x, top: y - 24, maxWidth: width }}
      >
        {name}
      </div>
    )
  })
}
