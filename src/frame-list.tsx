import type { FigPage } from './fig/list-pages'
import { Icon } from './ui/icon'

type FrameListProps = {
  pages: FigPage[]
  selectedId: string | null
  onSelect: (frameId: string) => void
}

export function FrameList({ pages, selectedId, onSelect }: FrameListProps) {
  return pages.map((page) => (
    <fieldset key={page.id} className="mb-5 min-w-0">
      <legend className="flex w-full items-center gap-2 px-3 pb-1.5 text-sm text-muted">
        <span className="truncate" title={page.name}>
          {page.name}
        </span>
        <span className="rounded-full bg-chrome-deep px-2 text-xs leading-5 tabular-nums">
          {page.frames.length}
        </span>
      </legend>
      {page.frames.map((frame) => (
        <label
          key={frame.id}
          title={frame.name}
          className="relative flex h-9 cursor-pointer items-center gap-2.5 rounded-full px-3 transition-colors duration-100 hover:bg-chrome-deep/60 has-checked:bg-chrome-deep has-checked:font-medium has-focus-visible:outline-2 has-focus-visible:outline-nod-ink"
        >
          <input
            type="radio"
            name="frame"
            checked={frame.id === selectedId}
            onChange={() => onSelect(frame.id)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
          <Icon name={frame.kind} />
          <span className="min-w-0 flex-1 truncate">{frame.name}</span>
          <span className="text-xs font-normal whitespace-nowrap text-muted tabular-nums">
            {frame.kind !== 'frame' && <span className="sr-only">{frame.kind}, </span>}
            {Math.round(frame.width)} × {Math.round(frame.height)}
          </span>
        </label>
      ))}
      {page.frames.length === 0 && (
        <p className="px-3 py-1 text-sm text-muted">No frames on this page</p>
      )}
      {page.looseLayers > 0 && (
        <p className="px-3 py-1 text-sm text-muted">
          {page.looseLayers === 1
            ? '1 layer outside a frame is not listed'
            : `${page.looseLayers} layers outside a frame are not listed`}
        </p>
      )}
    </fieldset>
  ))
}
