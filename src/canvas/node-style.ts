import type { CSSProperties } from 'react'
import type { Border, DesignNode, Outline, Shadow } from '../design/design-node'

/** CSS for everything about a node except its fills and contents. */
export function nodeStyle(node: DesignNode): CSSProperties {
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
    position: 'absolute',
    left: node.x,
    top: node.y,
    width: node.width,
    height: node.height,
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
