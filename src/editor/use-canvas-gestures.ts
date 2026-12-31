import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { childrenOf, pathTo, topmost } from '../design/design-document'
import type { DesignNode, FrameNode } from '../design/design-node'
import { invert, multiply } from '../design/matrix'
import { isTurned, update, type Operation } from '../design/operations'
import { useEditor } from './editor-context'
import { isLocked, type Viewport } from './editor-store'
import { overlaps, rectBetween, type Point, type Rect } from './geometry'
import { createNode, nextName, type NewNodeType } from './new-nodes'
import { isBackground, pickDeeper, pickNode, pickText } from './pick-node'
import { ordersAt, placeNodes, spotInLayout, type Spot } from './place-nodes'
import { resizeNode } from './resize-node'
import { zoomAt } from './viewport'

export type Handle = { x: -1 | 0 | 1; y: -1 | 0 | 1 }

/** What the overlay draws while something is being dragged. In design pixels. */
export type Guide =
  | { type: 'marquee'; rect: Rect }
  /** Where a drop will land, with a line between layers if a layout will place it. */
  | { type: 'drop'; target: Rect | null; line: Rect | null; ghosts: Rect[] }

type Start = { client: Point; world: Point }

type Gesture =
  | { type: 'pan'; start: Start; viewport: Viewport }
  /** Pressed, but not yet moved far enough to be a drag. */
  | { type: 'press'; start: Start; onDrag: () => Gesture; onClick: () => void }
  | { type: 'marquee'; start: Start; candidates: { id: string; rect: Rect }[]; keep: string[] }
  | { type: 'move'; start: Start; nodes: DesignNode[]; rects: Map<string, Rect>; spot: Spot | null }
  | { type: 'resize'; start: Start; node: DesignNode; rect: Rect; handle: Handle }
  | { type: 'draw'; start: Start; node: DesignNode; corner: Point }

const DRAG_AFTER = 4

export function useCanvasGestures() {
  const { store, geometry } = useEditor()
  const gesture = useRef<Gesture | null>(null)
  const [guide, setGuide] = useState<Guide | null>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [isPanning, setIsPanning] = useState(false)

  // React listens to the wheel passively, which would let the whole page zoom instead.
  useEffect(() => {
    const canvas = geometry.canvas.current
    if (!canvas) return
    function handleWheel(event: WheelEvent) {
      event.preventDefault()
      const { viewport } = store.getState()
      // A mouse wheel can report lines instead of pixels.
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1
      if (event.ctrlKey || event.metaKey) {
        const box = geometry.canvas.current?.getBoundingClientRect()
        const delta = Math.max(-60, Math.min(60, event.deltaY * unit))
        const scale = viewport.scale * Math.exp(-delta * 0.008)
        const x = event.clientX - (box?.left ?? 0)
        const y = event.clientY - (box?.top ?? 0)
        store.setViewport(zoomAt(viewport, scale, x, y))
        return
      }
      const [x, y] = event.shiftKey && event.deltaX === 0 ? [event.deltaY, 0] : [event.deltaX, event.deltaY]
      store.setViewport({ ...viewport, x: viewport.x - x * unit, y: viewport.y - y * unit })
    }
    canvas.addEventListener('wheel', handleWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', handleWheel)
  }, [store, geometry])

  // Escape gives up on a drag and puts everything back.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !gesture.current) return
      event.stopImmediatePropagation()
      gesture.current = null
      setGuide(null)
      setIsPanning(false)
      store.cancelPreview()
    }
    window.addEventListener('keydown', handleKeyDown, { capture: true })
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true })
  }, [store])

  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    const { typing, tool, viewport } = store.getState()
    const target = event.target instanceof Element ? event.target : null
    if (typing && target?.closest('[contenteditable]')) return
    // Leaves any field first, so that what was typed there goes to the layer it was meant for.
    event.currentTarget.focus({ preventScroll: true })
    if (gesture.current) return

    const start: Start = {
      client: { x: event.clientX, y: event.clientY },
      world: geometry.toWorld(event.clientX, event.clientY),
    }
    if (event.button === 1 || (event.button === 0 && tool === 'hand')) {
      event.preventDefault()
      gesture.current = { type: 'pan', start, viewport }
      setIsPanning(true)
    } else if (event.button !== 0) {
      return
    } else if (tool === 'select') {
      const handle = readHandle(target)
      gesture.current = handle ? startResize(start, handle) : pressOn(event, start)
    } else if (tool !== 'hand') {
      gesture.current = pressToDraw(event, start, tool)
    }
    if (gesture.current) event.currentTarget.setPointerCapture(event.pointerId)
    setHoveredId(null)
  }

  function startResize(start: Start, handle: Handle): Gesture | null {
    const { document, selection } = store.getState()
    const node = document.nodes.get(selection[0] ?? '')
    const rect = node && geometry.worldRect(node.id)
    return rect ? { type: 'resize', start, node, rect, handle } : null
  }

  function pressOn(event: PointerEvent, start: Start): Gesture {
    const isAdding = event.shiftKey
    const titleOf = event.target instanceof Element && event.target.closest<HTMLElement>('[data-title-of]')
    const titleId = titleOf ? titleOf.dataset.titleOf : undefined
    // A title stands for its whole screen, so that can be dragged by it straight away.
    if (titleId && !isAdding) store.select([titleId])
    const { document, selection } = store.getState()
    const [hitId] = titleId ? [titleId] : geometry.idsAt(event.clientX, event.clientY)
    const isDirect = event.ctrlKey || event.metaKey
    const picked =
      hitId === undefined
        ? null
        : isDirect
          ? (document.nodes.get(hitId) ?? null)
          : pickNode(document, hitId, selection)
    // Dragging anywhere on something selected moves it, even if a click would pick a part of it.
    // A whole screen is the exception, or its layers could not be dragged while it is selected.
    const isOnSelection =
      hitId !== undefined &&
      pathTo(document, hitId).some(
        (node) =>
          selection.includes(node.id) && (node.id === picked?.id || !isBackground(document, node)),
      )

    if (!picked || (isBackground(document, picked) && !selection.includes(picked.id))) {
      const parentId = picked?.id ?? null
      return {
        type: 'press',
        start,
        onDrag: () => startMarquee(start, parentId, isAdding ? [...selection] : []),
        onClick: () => {
          if (!isAdding) store.select(picked ? [picked.id] : [])
        },
      }
    }
    // Taking a layer out of the selection waits for the click, since Shift also straightens a drag.
    const isRemoving = isAdding && selection.includes(picked.id)
    if (isAdding) {
      if (!isRemoving) store.select([...selection, picked.id])
    } else if (!isOnSelection || isDirect) {
      store.select([picked.id])
    }
    return {
      type: 'press',
      start,
      onDrag: () => (isLocked(store.getState()) ? startMarquee(start, null, []) : startMove(start)),
      onClick: () => {
        if (isRemoving) store.select(selection.filter((id) => id !== picked.id))
        else if (!isAdding) store.select([picked.id])
      },
    }
  }

  function startMarquee(start: Start, parentId: string | null, keep: string[]): Gesture {
    const candidates = childrenOf(store.getState().document, parentId).flatMap(({ id }) => {
      const rect = geometry.worldRect(id)
      return rect ? [{ id, rect }] : []
    })
    return { type: 'marquee', start, candidates, keep }
  }

  function startMove(start: Start): Gesture {
    const { document, selection } = store.getState()
    const nodes = topmost(document, selection)
    const rects = new Map(nodes.flatMap(({ id }) => {
      const rect = geometry.worldRect(id)
      return rect ? [[id, rect] as const] : []
    }))
    return { type: 'move', start, nodes, rects, spot: null }
  }

  function pressToDraw(event: PointerEvent, start: Start, type: NewNodeType): Gesture {
    const { document } = store.getState()
    const parent = frameAt(event.clientX, event.clientY, new Set())
    const rectOf = geometry.worldRect
    const corner = (parent && rectOf(parent.id)) ?? { x: 0, y: 0 }
    const spot: Spot = parent?.layout
      ? spotInLayout(document, parent.id, parent.layout, start.world, rectOf, new Set())
      : { parentId: parent?.id ?? null, beforeId: null }
    const make = (width: number, height: number) =>
      createNode({
        type,
        name: nextName(document, type),
        parentId: spot.parentId,
        order: ordersAt(document, spot, 1)[0] ?? '',
        position: parent?.layout ? 'flow' : 'absolute',
        rect: {
          x: Math.round(start.world.x - corner.x),
          y: Math.round(start.world.y - corner.y),
          width,
          height,
        },
      })
    return {
      type: 'press',
      start,
      onDrag: () => ({ type: 'draw', start, node: make(1, 1), corner }),
      onClick: () => finishDrawing(type === 'text' ? make(0, 24) : make(100, 100)),
    }
  }

  function finishDrawing(node: DesignNode) {
    store.setTool('select')
    if (node.type === 'text') {
      // Only becomes part of the design once something has been typed.
      store.preview([{ op: 'create', node }])
      store.select([node.id])
      store.setTyping({ id: node.id, isNew: true })
    } else {
      store.commit([{ op: 'create', node }], { select: [node.id] })
    }
  }

  /** The innermost frame at a point that could take a layer dropped there. */
  function frameAt(x: number, y: number, moving: ReadonlySet<string>): FrameNode | null {
    const { document } = store.getState()
    for (const id of geometry.idsAt(x, y)) {
      const path = pathTo(document, id)
      if (path.some((node) => moving.has(node.id))) continue
      const frame = path.findLast((node) => node.type === 'frame')
      // Positions inside a turned or masked frame cannot be worked out from its box.
      if (frame?.type === 'frame' && !frame.mask && !isTurned(document, frame.id)) return frame
    }
    return null
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    if (!gesture.current) {
      updateHover(event)
      return
    }
    const { start } = gesture.current
    const dx = event.clientX - start.client.x
    const dy = event.clientY - start.client.y
    if (gesture.current.type === 'press') {
      if (Math.hypot(dx, dy) < DRAG_AFTER) return
      gesture.current = gesture.current.onDrag()
    }
    const current = gesture.current
    const world = geometry.toWorld(event.clientX, event.clientY)
    switch (current.type) {
      case 'press':
        return
      case 'pan':
        store.setViewport({
          ...current.viewport,
          x: current.viewport.x + dx,
          y: current.viewport.y + dy,
        })
        return
      case 'marquee': {
        const rect = rectBetween(start.world, world)
        setGuide({ type: 'marquee', rect })
        const inside = current.candidates.filter((node) => overlaps(rect, node.rect))
        store.select([...new Set([...current.keep, ...inside.map(({ id }) => id)])])
        return
      }
      case 'move':
        dragNodes(current, event, world)
        return
      case 'resize':
        store.preview(resizeTo(current, world, event.shiftKey))
        return
      case 'draw': {
        current.node = drawTo(current, world, event.shiftKey)
        store.preview([{ op: 'create', node: current.node }])
        return
      }
    }
  }

  function updateHover(event: PointerEvent) {
    const isOnButton = event.target instanceof Element && event.target.closest('button') !== null
    const { document, selection, tool, typing } = store.getState()
    const [hitId] =
      tool === 'select' && !typing && !isOnButton ? geometry.idsAt(event.clientX, event.clientY) : []
    const isDirect = event.ctrlKey || event.metaKey
    const node =
      hitId === undefined
        ? null
        : isDirect
          ? document.nodes.get(hitId)
          : pickNode(document, hitId, selection)
    setHoveredId(node && !isBackground(document, node) ? node.id : null)
  }

  function dragNodes(
    current: Extract<Gesture, { type: 'move' }>,
    event: PointerEvent,
    world: Point,
  ) {
    const { document } = store.getState()
    const { nodes, rects, start } = current
    const by = moveBy(start.world, world, event.shiftKey)
    const moving = new Set(nodes.map(({ id }) => id))
    const parent = frameAt(event.clientX, event.clientY, moving)
    const parentId = parent?.id ?? null
    const staysPut = nodes.every((node) => node.parentId === parentId)
    const isPlaced = nodes.some((node) => node.position === 'flow') || !staysPut
    current.spot =
      parent?.layout && isPlaced
        ? spotInLayout(document, parent.id, parent.layout, world, geometry.worldRect, moving)
        : staysPut
          ? null
          : { parentId, beforeId: null }

    store.preview(freeMoves(nodes, by))
    const ghosts = nodes.flatMap((node) => {
      const rect = rects.get(node.id)
      return rect && node.position === 'flow'
        ? [{ ...rect, x: rect.x + by.x, y: rect.y + by.y }]
        : []
    })
    const target = parent && isPlaced ? geometry.worldRect(parent.id) : null
    const line =
      parent?.layout && current.spot ? insertionLine(parent, current.spot, moving) : null
    setGuide(isPlaced ? { type: 'drop', target, line, ghosts } : null)
  }

  /** Layers outside a layout follow the pointer. The rest wait until they are dropped. */
  function freeMoves(nodes: DesignNode[], by: Point): Operation[] {
    const { saved } = store.getState()
    return nodes.flatMap((node) => {
      if (node.position === 'flow') return []
      const local = intoParent(node, by)
      return update(node, { x: node.x + local.x, y: node.y + local.y })
    })

    /** A rotated parent moves its children along its own axes, not those of the screen. */
    function intoParent(node: DesignNode, { x, y }: Point): Point {
      const turned = pathTo(saved, node.id)
        .slice(0, -1)
        .flatMap(({ transform }) => (transform ? [{ ...transform, e: 0, f: 0 }] : []))
      const [first, ...others] = turned
      const back = first && invert(others.reduce(multiply, first))
      return back ? { x: back.a * x + back.c * y, y: back.b * x + back.d * y } : { x, y }
    }
  }

  function insertionLine(
    frame: FrameNode,
    spot: Spot,
    moving: ReadonlySet<string>,
  ): Rect | null {
    if (!frame.layout) return null
    const isRow = frame.layout.direction === 'row'
    const others = childrenOf(store.getState().document, frame.id).filter(
      (child) => child.position === 'flow' && !moving.has(child.id),
    )
    const found = others.findIndex(({ id }) => id === spot.beforeId)
    const index = found === -1 ? others.length : found
    const rectAt = (at: number) => {
      const node = others[at]
      return node ? geometry.worldRect(node.id) : null
    }
    const next = rectAt(index)
    const previous = rectAt(index - 1)
    const beside = next ?? previous
    if (!beside) return null
    const gap = frame.layout.gap / 2
    if (isRow) {
      const x = next ? next.x - gap : beside.x + beside.width + gap
      return { x, y: beside.y, width: 0, height: beside.height }
    }
    const y = next ? next.y - gap : beside.y + beside.height + gap
    return { x: beside.x, y, width: beside.width, height: 0 }
  }

  function handlePointerUp(event: PointerEvent<HTMLElement>) {
    const current = gesture.current
    gesture.current = null
    setGuide(null)
    setIsPanning(false)
    if (!current) return
    const world = geometry.toWorld(event.clientX, event.clientY)
    switch (current.type) {
      case 'press':
        current.onClick()
        return
      case 'move':
        dropNodes(current, moveBy(current.start.world, world, event.shiftKey))
        return
      case 'resize':
        store.commit(resizeTo(current, world, event.shiftKey))
        return
      case 'draw':
        finishDrawing(current.node)
        return
    }
  }

  function dropNodes({ nodes, rects, spot }: Extract<Gesture, { type: 'move' }>, by: Point) {
    const { saved } = store.getState()
    if (!spot) {
      store.commit(freeMoves(nodes, by))
      return
    }
    const rectOf = (id: string) => {
      const rect = rects.get(id)
      return rect ? { ...rect, x: rect.x + by.x, y: rect.y + by.y } : geometry.worldRect(id)
    }
    // A layer that stays in its frame but floats above the layout only changes position.
    const isFree = (node: DesignNode) =>
      node.parentId === spot.parentId && node.position === 'absolute'
    store.commit([
      ...freeMoves(nodes.filter(isFree), by),
      ...placeNodes(saved, nodes.filter((node) => !isFree(node)), spot, rectOf),
    ])
  }

  function handleCancel() {
    gesture.current = null
    setGuide(null)
    setIsPanning(false)
    store.cancelPreview()
  }

  function handleDoubleClick(event: MouseEvent) {
    const { document, selection, tool, typing } = store.getState()
    const hitIds = geometry.idsAt(event.clientX, event.clientY)
    const [hitId] = hitIds
    if (tool !== 'select' || typing || hitId === undefined) return
    // Text opens at once. Anything else goes one level deeper with each double-click.
    const text = pickText(document, hitIds)
    const picked = text ?? pickDeeper(document, hitId, selection)
    if (!picked) return
    store.select([picked.id])
    if (text) store.setTyping({ id: text.id, isNew: false })
  }

  return {
    guide,
    hoveredId,
    isPanning,
    handlers: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onPointerCancel: handleCancel,
      onPointerLeave: () => setHoveredId(null),
      onDoubleClick: handleDoubleClick,
    },
  }
}

function readHandle(target: Element | null): Handle | null {
  const name = target instanceof HTMLElement ? target.dataset.handle : undefined
  return HANDLES.find((handle) => handleName(handle) === name) ?? null
}

export const HANDLES: Handle[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
]

export function handleName({ x, y }: Handle): string {
  return `${{ [-1]: 'n', 0: '', 1: 's' }[y]}${{ [-1]: 'w', 0: '', 1: 'e' }[x]}`
}

/** Whole pixels, along one axis only while Shift is held. */
function moveBy(from: Point, to: Point, isStraight: boolean): Point {
  const x = Math.round(to.x - from.x)
  const y = Math.round(to.y - from.y)
  if (!isStraight) return { x, y }
  return Math.abs(x) > Math.abs(y) ? { x, y: 0 } : { x: 0, y }
}

function resizeTo(
  { start, node, rect, handle }: Extract<Gesture, { type: 'resize' }>,
  world: Point,
  keepsShape: boolean,
): Operation[] {
  let width = Math.max(1, Math.round(rect.width + (world.x - start.world.x) * handle.x))
  let height = Math.max(1, Math.round(rect.height + (world.y - start.world.y) * handle.y))
  if (keepsShape && handle.x !== 0 && handle.y !== 0 && rect.width > 0 && rect.height > 0) {
    const scale = Math.max(width / rect.width, height / rect.height)
    width = Math.max(1, Math.round(rect.width * scale))
    height = Math.max(1, Math.round(rect.height * scale))
  }
  const size = { ...(handle.x !== 0 && { width }), ...(handle.y !== 0 && { height }) }
  return update(node, {
    ...resizeNode(node, rect, size),
    // Dragging the left or top edge must leave the opposite edge where it is.
    ...(node.position === 'absolute' && {
      x: handle.x === -1 ? node.x + rect.width - width : node.x,
      y: handle.y === -1 ? node.y + rect.height - height : node.y,
    }),
  })
}

function drawTo(
  { start, node, corner }: Extract<Gesture, { type: 'draw' }>,
  world: Point,
  isSquare: boolean,
): DesignNode {
  const side = Math.max(Math.abs(world.x - start.world.x), Math.abs(world.y - start.world.y))
  const end = isSquare
    ? {
        x: start.world.x + side * (world.x < start.world.x ? -1 : 1),
        y: start.world.y + side * (world.y < start.world.y ? -1 : 1),
      }
    : world
  const rect = rectBetween(start.world, end)
  return {
    ...node,
    x: Math.round(rect.x - corner.x),
    y: Math.round(rect.y - corner.y),
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
  }
}
