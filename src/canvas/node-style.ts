import type { CSSProperties } from 'react'
import type { Border, DesignNode, FrameNode, Layout, Outline, Shadow } from '../design/design-node'

/** CSS for everything about a node except its fills and contents. */
export function nodeStyle(
  node: DesignNode,
  parentLayout: Layout | null,
  parentHugsWidth: boolean,
): CSSProperties {
  const isBox = 'fills' in node
  // A box shadow follows the box. Anything else needs a filter that follows what is drawn.
  const hasBoxShadow = isBox && node.fills.length > 0
  const filters = [
    ...(hasBoxShadow ? [] : node.shadows.filter((shadow) => shadow.kind === 'drop')).map(
      ({ x, y, blur, color }) => `drop-shadow(${x}px ${y}px ${blur / 2}px ${color})`,
    ),
    ...(node.layerBlur ? [`blur(${node.layerBlur}px)`] : []),
  ]
  const t = node.transform
  const style: CSSProperties = {
    ...placementStyle(node, parentLayout, parentHugsWidth),
    ...node.limits,
    transform: t && `matrix(${t.a}, ${t.b}, ${t.c}, ${t.d}, 0, 0)`,
    transformOrigin: t && '0 0',
    opacity: node.opacity === 1 ? undefined : node.opacity,
    mixBlendMode: node.blendMode,
    filter: filters.length > 0 ? filters.join(' ') : undefined,
    backdropFilter: node.backgroundBlur ? `blur(${node.backgroundBlur}px)` : undefined,
  }
  if (!isBox) return style

  return {
    ...style,
    borderRadius:
      node.type === 'ellipse' ? '50%' : node.radius.map((radius) => `${radius}px`).join(' '),
    boxShadow: hasBoxShadow && node.shadows.length > 0 ? boxShadow(node.shadows) : undefined,
    overflow: node.type === 'frame' && node.clip ? 'hidden' : undefined,
    ...(node.type === 'frame' && node.mask && maskStyle(node.mask, node)),
    ...(node.border && borderStyle(node.border)),
    ...(node.type === 'frame' && node.layout && layoutStyle(node.layout, node)),
  }
}

function placementStyle(
  node: DesignNode,
  parentLayout: Layout | null,
  parentHugsWidth: boolean,
): CSSProperties {
  const { sizing } = node
  const width = { fixed: node.width, hug: 'max-content', fill: 'auto' }[sizing.width]
  const height = { fixed: node.height, hug: 'max-content', fill: 'auto' }[sizing.height]
  if (node.position === 'absolute' || !parentLayout) {
    return { position: 'absolute', left: node.x, top: node.y, width, height }
  }
  const isRow = parentLayout.direction === 'row'
  const along = isRow ? sizing.width : sizing.height
  const across = isRow ? sizing.height : sizing.width
  // A stretched node that reaches its maximum would sit at the start, whatever the alignment.
  const hasMaximum = (isRow ? node.limits?.maxHeight : node.limits?.maxWidth) !== undefined
  const fillAcross = across === 'fill' && hasMaximum ? '100%' : null
  return {
    position: 'relative',
    width: isRow ? width : (fillAcross ?? width),
    height: isRow ? (fillAcross ?? height) : height,
    // Equal shares of the space left, however much each one holds.
    flex: along === 'fill' ? '1 1 0' : 'none',
    // Without this, CSS would not let a filling node get narrower than its contents.
    ...(along === 'fill' && (isRow ? { minWidth: 0 } : { minHeight: 0 })),
    alignSelf: across === 'fill' && !hasMaximum ? 'stretch' : undefined,
    // A parent hugs its other children, so one that fills it must not push it wider.
    ...(sizing.width === 'fill' &&
      parentHugsWidth && { width: 0, minWidth: isRow ? 0 : '100%' }),
    // The overlap between siblings is a margin too, and is added to this one.
    margin: node.margin,
  }
}

const FLEX_ALIGN = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  baseline: 'baseline',
} as const

function layoutStyle(layout: Layout, node: FrameNode): CSSProperties {
  const { direction, gap, justify, align, wrap } = layout
  const isRow = direction === 'row'
  // CSS gaps cannot be negative. Overlapping children get a margin instead.
  const between = Math.max(gap, 0)
  return {
    display: 'flex',
    flexDirection: direction,
    padding: fitPadding(layout.padding, node).map((side) => `${side}px`).join(' '),
    columnGap: isRow ? between : wrap?.gap,
    rowGap: isRow ? wrap?.gap : between,
    justifyContent: justify === 'start' || justify === 'end' ? FLEX_ALIGN[justify] : justify,
    alignItems: FLEX_ALIGN[align],
    flexWrap: wrap ? 'wrap' : undefined,
    alignContent: wrap ? (wrap.spread ? 'space-between' : 'flex-start') : undefined,
  }
}

/** CSS cannot make a box smaller than its padding. Figma can, so the padding gives way. */
function fitPadding([top, right, bottom, left]: Layout['padding'], node: FrameNode) {
  const fit = (total: number, size: number, isFixed: boolean) =>
    isFixed && total > size ? size / total : 1
  const x = fit(left + right, node.width, node.sizing.width === 'fixed')
  const y = fit(top + bottom, node.height, node.sizing.height === 'fixed')
  return [top * y, right * x, bottom * y, left * x]
}

/** What a child needs because of its place among its siblings. */
export function siblingStyle(
  layout: Layout | null,
  child: DesignNode,
  index: number,
  count: number,
): CSSProperties {
  if (!layout) return {}
  const overlap = layout.gap < 0 && index > 0 ? layout.gap + (child.margin ?? 0) : undefined
  return {
    ...(overlap !== undefined &&
      (layout.direction === 'row' ? { marginLeft: overlap } : { marginTop: overlap })),
    zIndex: layout.firstOnTop ? count - index : undefined,
  }
}

function boxShadow(shadows: Shadow[]): string {
  return shadows
    .map(
      ({ kind, x, y, blur, spread, color }) =>
        `${kind === 'inner' ? 'inset ' : ''}${x}px ${y}px ${blur}px ${spread}px ${color}`,
    )
    .join(', ')
}

/** Drawn as an outline because a CSS border would push the children inwards. */
function borderStyle({ color, width, align }: Border): CSSProperties {
  const offset = { inside: -width, center: -width / 2, outside: 0 }[align]
  return { outline: `${width}px solid ${color}`, outlineOffset: offset }
}

function maskStyle(mask: Outline[], size: { width: number; height: number }): CSSProperties {
  const paths = mask.map(({ d, fillRule }) => `<path d="${d}" fill-rule="${fillRule}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}">${paths}</svg>`
  return {
    maskImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
    maskSize: '100% 100%',
  }
}
