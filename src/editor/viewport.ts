import { childrenOf } from '../design/design-document'
import type { Editor } from './editor-context'
import type { Viewport } from './editor-store'
import { overlaps, surround } from './geometry'

const MIN_SCALE = 0.02
const MAX_SCALE = 32
const MARGIN = 48

/** Zooms while keeping one point of the canvas still. */
export function zoomAt(viewport: Viewport, scale: number, x: number, y: number): Viewport {
  const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
  const ratio = next / viewport.scale
  return { scale: next, x: x - (x - viewport.x) * ratio, y: y - (y - viewport.y) * ratio }
}

export function zoomTo({ store, geometry }: Editor, scale: number) {
  const canvas = geometry.canvas.current
  if (!canvas) return
  const { viewport } = store.getState()
  store.setViewport(zoomAt(viewport, scale, canvas.clientWidth / 2, canvas.clientHeight / 2))
}

export function zoomBy(editor: Editor, factor: number) {
  zoomTo(editor, editor.store.getState().viewport.scale * factor)
}

/** Moves the canvas to some layers, unless part of them is already in view. */
export function reveal({ store, geometry }: Editor, ids: readonly string[]) {
  const canvas = geometry.canvas.current
  const box = surround(ids.flatMap((id) => geometry.worldRect(id) ?? []))
  if (!canvas || !box) return
  const { viewport } = store.getState()
  const corner = geometry.toWorld(
    canvas.getBoundingClientRect().left,
    canvas.getBoundingClientRect().top,
  )
  const view = {
    ...corner,
    width: canvas.clientWidth / viewport.scale,
    height: canvas.clientHeight / viewport.scale,
  }
  if (overlaps(view, box)) return
  store.setViewport({
    ...viewport,
    x: canvas.clientWidth / 2 - (box.x + box.width / 2) * viewport.scale,
    y: canvas.clientHeight / 2 - (box.y + box.height / 2) * viewport.scale,
  })
}

/** Shows the whole design, without zooming in past its real size. */
export function zoomToFit({ store, geometry }: Editor) {
  const canvas = geometry.canvas.current
  if (!canvas) return
  const roots = childrenOf(store.getState().document, null)
  const box = surround(roots.flatMap(({ id }) => geometry.worldRect(id) ?? []))
  if (!box) {
    store.setViewport({ x: MARGIN, y: MARGIN, scale: 1 })
    return
  }
  const { clientWidth, clientHeight } = canvas
  const scale = Math.min(
    1,
    Math.max(MIN_SCALE, (clientWidth - MARGIN * 2) / (box.width || 1)),
    // Very tall pages would become unreadable, so they fit by width and scroll instead.
    Math.max((clientHeight - MARGIN * 2) / (box.height || 1), 0.25),
  )
  const isTall = box.height * scale > clientHeight - MARGIN * 2
  store.setViewport({
    scale,
    x: (clientWidth - box.width * scale) / 2 - box.x * scale,
    y: (isTall ? MARGIN : (clientHeight - box.height * scale) / 2) - box.y * scale,
  })
}
