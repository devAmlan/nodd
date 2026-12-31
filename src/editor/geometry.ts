import type { RefObject } from 'react'
import type { Measured } from '../agent/measured'
import type { EditorStore } from './editor-store'

export type Point = { x: number; y: number }
export type Rect = Point & { width: number; height: number }

export type Geometry = ReturnType<typeof createGeometry>

/**
 * Reads positions from the page, because the browser is what lays the design out. "World" means
 * design pixels from the design's origin, whatever the zoom.
 */
export function createGeometry(store: EditorStore, canvas: RefObject<HTMLDivElement | null>) {
  function elementOf(id: string): HTMLElement | null {
    return canvas.current?.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(id)}"]`) ?? null
  }

  function toWorld(clientX: number, clientY: number): Point {
    const corner = canvas.current?.getBoundingClientRect()
    const { x, y, scale } = store.getState().viewport
    return {
      x: (clientX - (corner?.left ?? 0) - x) / scale,
      y: (clientY - (corner?.top ?? 0) - y) / scale,
    }
  }

  return {
    canvas,
    elementOf,
    toWorld,

    worldRect(id: string): Rect | null {
      const box = elementOf(id)?.getBoundingClientRect()
      if (!box) return null
      // The zoom has to come from the page too, which can be one step behind the editor's state.
      const world = canvas.current?.querySelector('[data-world]')
      const origin = world?.getBoundingClientRect()
      if (!world || !origin) return null
      const scale = new DOMMatrixReadOnly(getComputedStyle(world).transform).a
      return {
        x: tidy((box.left - origin.left) / scale),
        y: tidy((box.top - origin.top) / scale),
        width: tidy(box.width / scale),
        height: tidy(box.height / scale),
      }
    },

    /** Every node at once, which is much quicker than asking for them one by one. */
    measureAll(): Measured {
      const world = canvas.current?.querySelector('[data-world]')
      if (!world) return new Map()
      const origin = world.getBoundingClientRect()
      const scale = new DOMMatrixReadOnly(getComputedStyle(world).transform).a
      return new Map(
        [...world.querySelectorAll<HTMLElement>('[data-node-id]')].map((element) => {
          const box = element.getBoundingClientRect()
          const rect = {
            x: tidy((box.left - origin.left) / scale),
            y: tidy((box.top - origin.top) / scale),
            width: tidy(box.width / scale),
            height: tidy(box.height / scale),
          }
          const isTextCut =
            element.scrollHeight > element.clientHeight + 2 ||
            element.scrollWidth > element.clientWidth + 2
          return [element.dataset.nodeId ?? '', { rect, isTextCut }]
        }),
      )
    },

    /** The IDs of the nodes under a point on the page, front to back. */
    idsAt(clientX: number, clientY: number): string[] {
      const ids = document.elementsFromPoint(clientX, clientY).flatMap((element) => {
        const node = element.closest<HTMLElement>('[data-node-id]')
        return node?.dataset.nodeId && canvas.current?.contains(node) ? [node.dataset.nodeId] : []
      })
      return [...new Set(ids)]
    },
  }
}

/** Removes the tiny errors that zooming leaves in measured lengths. */
export function tidy(value: number): number {
  return Math.round(value * 100) / 100
}

export function rectBetween(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  }
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

export function surround(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null
  const x = Math.min(...rects.map((rect) => rect.x))
  const y = Math.min(...rects.map((rect) => rect.y))
  return {
    x,
    y,
    width: Math.max(...rects.map((rect) => rect.x + rect.width)) - x,
    height: Math.max(...rects.map((rect) => rect.y + rect.height)) - y,
  }
}
