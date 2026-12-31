import { useId } from 'react'
import type { GradientPaint, VectorNode } from '../design/design-node'
import { invert, multiply } from '../design/matrix'

export function VectorView({ node }: { node: VectorNode }) {
  const id = useId()
  return (
    // Browsers skip an SVG with no width or height, which would hide straight lines.
    <svg
      width={node.width || 1}
      height={node.height || 1}
      style={{ display: 'block', overflow: 'visible' }}
    >
      {node.paths.flatMap((path, pathIndex) =>
        path.fills.map((fill, fillIndex) => {
          if (fill.type === 'image') return null
          const key = `${id}-${pathIndex}-${fillIndex}`
          return (
            <g key={key} style={{ mixBlendMode: fill.blendMode }}>
              {path.clip && (
                <clipPath id={`${key}-clip`}>
                  <path d={path.clip.d} clipRule={path.clip.fillRule} />
                </clipPath>
              )}
              {fill.type !== 'solid' && <Gradient id={key} paint={fill} node={node} />}
              <path
                d={path.d}
                fillRule={path.fillRule}
                fill={fill.type === 'solid' ? fill.color : `url(#${key})`}
                clipPath={path.clip && `url(#${key}-clip)`}
              />
            </g>
          )
        }),
      )}
    </svg>
  )
}

type GradientProps = { id: string; paint: GradientPaint; node: VectorNode }

function Gradient({ id, paint, node }: GradientProps) {
  const fromGradient = invert(paint.toGradient)
  // A straight line has no height, which would flatten the gradient to nothing.
  const toPixels = { a: node.width || 1, b: 0, c: 0, d: node.height || 1, e: 0, f: 0 }
  const m = fromGradient && multiply(toPixels, fromGradient)
  const shared = {
    id,
    gradientUnits: 'userSpaceOnUse' as const,
    gradientTransform: m ? `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})` : undefined,
  }
  const stops = paint.stops.map((stop, index) => (
    <stop key={index} offset={stop.position} stopColor={stop.color} />
  ))
  return paint.type === 'linear' ? (
    <linearGradient {...shared} x1={0} y1={0} x2={1} y2={0}>
      {stops}
    </linearGradient>
  ) : (
    <radialGradient {...shared} cx={0.5} cy={0.5} r={0.5}>
      {stops}
    </radialGradient>
  )
}
