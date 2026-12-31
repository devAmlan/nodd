import { orderKeys } from './design/order-key'
import type { ImportedFrame } from './fig/fig-worker'
import type { FigFrame } from './fig/list-pages'

const PAGE_GAP = 400

export type PickedFrame = { listed: FigFrame; frame: ImportedFrame }

/**
 * Puts frames from any number of pages in one design. Frames keep their arrangement on their
 * own page, and the pages go side by side. Each page lists its frontmost frame first.
 */
export function joinPages(
  pages: readonly (readonly PickedFrame[])[],
): Pick<ImportedFrame, 'nodes' | 'images'> {
  const picked = pages.flat()
  // Keys from different pages or sections cannot be compared, so every frame gets a new one.
  const orders = orderKeys(picked.length).reverse()
  let pageLeft = 0
  let index = 0

  const nodes = pages.flatMap((page) => {
    if (page.length === 0) return []
    const boxes = page.map(({ listed }) => listed.bounds)
    const left = Math.min(...boxes.map(({ x }) => x))
    const top = Math.min(...boxes.map(({ y }) => y))
    const right = Math.max(...boxes.map(({ x, width }) => x + width))
    const shiftX = pageLeft - left
    pageLeft += right - left + PAGE_GAP

    return page.flatMap(({ listed, frame }) => {
      const order = orders[index++]
      return frame.nodes.map((node) =>
        node.parentId === null
          ? {
              ...node,
              x: listed.corner.x + shiftX,
              y: listed.corner.y - top,
              order: order ?? node.order,
            }
          : node,
      )
    })
  })
  return { nodes, images: new Map(picked.flatMap(({ frame }) => [...frame.images])) }
}
