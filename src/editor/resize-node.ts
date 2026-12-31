import type { DesignNode, Paint } from '../design/design-node'
import type { NodePatch } from '../design/operations'

type Size = { width: number; height: number }

/** Sets one or both sides to a fixed length. `from` is the size the node has on screen. */
export function resizeNode(node: DesignNode, from: Size, to: Partial<Size>): NodePatch {
  const size = { width: to.width ?? from.width, height: to.height ?? from.height }
  const patch = {
    ...(to.width !== undefined && { width: to.width }),
    ...(to.height !== undefined && { height: to.height }),
    sizing: {
      width: to.width === undefined ? node.sizing.width : ('fixed' as const),
      height: to.height === undefined ? node.sizing.height : ('fixed' as const),
    },
  }
  switch (node.type) {
    case 'text':
      // Text with a set width breaks its lines to fit.
      return to.width === undefined ? patch : { ...patch, wrap: true }
    case 'vector':
      return { ...patch, drawnAt: node.drawnAt ?? { width: node.width, height: node.height } }
    default:
      return { ...patch, fills: node.fills.map((fill) => scaleCrop(fill, from, size)) }
  }
}

/** A cropped image is placed in pixels, so it has to grow with its box. */
function scaleCrop(fill: Paint, from: Size, to: Size): Paint {
  if (fill.type !== 'image' || fill.placement.mode !== 'crop') return fill
  const x = from.width > 0 ? to.width / from.width : 1
  const y = from.height > 0 ? to.height / from.height : 1
  const { placement } = fill
  return {
    ...fill,
    placement: {
      mode: 'crop',
      x: placement.x * x,
      y: placement.y * y,
      width: placement.width * x,
      height: placement.height * y,
    },
  }
}
