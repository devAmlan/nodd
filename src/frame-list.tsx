import { FrameThumbnail } from './canvas/frame-thumbnail'
import type { FigPage } from './fig/list-pages'
import type { FrameLoader } from './frame-loader'
import { Checkbox } from './ui/checkbox'

type FrameListProps = {
  pages: FigPage[]
  loader: FrameLoader
  /** The frame shown in the preview. */
  shownId: string | null
  pickedIds: ReadonlySet<string>
  onShow: (frameId: string) => void
  onPick: (frameIds: string[], isPicked: boolean) => void
}

export function FrameList({ pages, loader, shownId, pickedIds, onShow, onPick }: FrameListProps) {
  return pages.map((page) => {
    const frameIds = page.frames.map(({ id }) => id)
    const pickedCount = frameIds.filter((id) => pickedIds.has(id)).length
    const isAllPicked = pickedCount > 0 && pickedCount === frameIds.length
    return (
      <section key={page.id} aria-label={page.name} className="mb-5">
        <div className="flex h-8 items-center gap-3 px-3 text-sm text-muted">
          {frameIds.length > 0 && (
            <Checkbox
              label={`All frames on ${page.name}`}
              checked={isAllPicked}
              isMixed={pickedCount > 0 && !isAllPicked}
              onChange={(isPicked) => onPick(frameIds, isPicked)}
            />
          )}
          <h2 className="truncate" title={page.name}>
            {page.name}
          </h2>
          <span className="rounded-full bg-chrome-deep px-2 text-xs leading-5 tabular-nums">
            {frameIds.length}
          </span>
        </div>
        <ul>
          {page.frames.map((frame) => (
            <li
              key={frame.id}
              className={`flex items-center gap-3 rounded-2xl pl-3 transition-colors duration-100 ${frame.id === shownId ? 'bg-chrome-deep' : 'hover:bg-chrome-deep/60'}`}
            >
              <Checkbox
                label={`Pick ${frame.name}`}
                checked={pickedIds.has(frame.id)}
                onChange={(isPicked) => onPick([frame.id], isPicked)}
              />
              <button
                type="button"
                aria-current={frame.id === shownId}
                title={frame.name}
                onClick={() => onShow(frame.id)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl py-2 pr-3 text-left"
              >
                <FrameThumbnail frame={frame} loader={loader} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{frame.name}</span>
                  <span className="block truncate text-xs text-muted tabular-nums">
                    {Math.round(frame.width)} × {Math.round(frame.height)}
                    {frame.kind !== 'frame' && `, ${frame.kind}`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {frameIds.length === 0 && (
          <p className="px-3 py-1 text-sm text-muted">No frames on this page</p>
        )}
        {page.looseLayers > 0 && (
          <p className="px-3 py-1 text-sm text-muted">
            {page.looseLayers === 1
              ? '1 layer outside a frame is not listed'
              : `${page.looseLayers} layers outside a frame are not listed`}
          </p>
        )}
      </section>
    )
  })
}
