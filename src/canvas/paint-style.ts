import type { CSSProperties } from 'react'
import type { GradientPaint, ImagePlacement, Paint } from '../design/design-node'

type Size = { width: number; height: number }

/** CSS for one paint, covering the whole box. */
export function paintStyle(paint: Paint, size: Size, imageUrls: ReadonlyMap<string, string>): CSSProperties {
  switch (paint.type) {
    case 'solid':
      return { backgroundColor: paint.color }
    case 'linear':
      return { backgroundImage: linearGradient(paint, size) }
    case 'radial':
      return { backgroundImage: radialGradient(paint, size) }
    case 'image': {
      const url = imageUrls.get(paint.assetId)
      return url ? { backgroundImage: `url("${url}")`, ...placementStyle(paint.placement) } : {}
    }
  }
}

function placementStyle(placement: ImagePlacement): CSSProperties {
  switch (placement.mode) {
    case 'cover':
    case 'contain':
      return {
        backgroundSize: placement.mode,
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }
    case 'tile':
      return { backgroundSize: `${placement.width}px ${placement.height}px` }
    case 'crop':
      return {
        backgroundSize: `${placement.width}px ${placement.height}px`,
        backgroundPosition: `${placement.x}px ${placement.y}px`,
        backgroundRepeat: 'no-repeat',
      }
  }
}

function linearGradient({ toGradient: m, stops }: GradientPaint, size: Size): string {
  // How much the gradient advances per pixel to the right and per pixel down.
  const right = m.a / (size.width || 1)
  const down = m.c / (size.height || 1)
  const perPixel = Math.hypot(right, down)
  if (perPixel === 0) return `linear-gradient(${stops[0]?.color} 0 0)`

  // CSS measures along a line through the centre whose length depends on the angle.
  const angle = Math.atan2(right, -down)
  const length = Math.abs(size.width * Math.sin(angle)) + Math.abs(size.height * Math.cos(angle))
  const atCentre = m.a / 2 + m.c / 2 + m.e
  const list = matchFigmaFade(stops).map(
    ({ color, position }) => `${color} ${length / 2 + (position - atCentre) / perPixel}px`,
  )
  return `linear-gradient(${angle}rad, ${list.join(', ')})`
}

const FADE_STEPS = 12

/**
 * CSS weights each colour by its opacity as it blends, and Figma does not. That changes the look
 * of any fade between two colours, so the steps in between are worked out Figma's way.
 */
function matchFigmaFade(stops: GradientPaint['stops']): GradientPaint['stops'] {
  return stops.flatMap((stop, index) => {
    const next = stops[index + 1]
    if (!next) return [stop]
    const from = parseHex(stop.color)
    const to = parseHex(next.color)
    if (from.alpha === to.alpha) return [stop]
    return Array.from({ length: FADE_STEPS }, (_, step) => {
      const t = step / FADE_STEPS
      const mix = (a: number, b: number) => a + (b - a) * t
      const rgb = from.rgb.map((channel, i) => mix(channel, to.rgb[i] ?? 0).toFixed(1))
      return {
        position: mix(stop.position, next.position),
        color: `rgb(${rgb.join(' ')} / ${mix(from.alpha, to.alpha).toFixed(4)})`,
      }
    })
  })
}

/** Reads #rrggbb or #rrggbbaa, the two forms a design uses. */
function parseHex(color: string) {
  const channel = (start: number) => Number.parseInt(color.slice(start, start + 2), 16)
  return {
    rgb: [channel(1), channel(3), channel(5)],
    alpha: color.length > 7 ? channel(7) / 255 : 1,
  }
}

/** CSS ellipses cannot be tilted, so a tilted gradient is drawn upright at the same size. */
function radialGradient({ toGradient: m, stops }: GradientPaint, size: Size): string {
  const determinant = m.a * m.d - m.b * m.c
  if (determinant === 0) return `linear-gradient(${stops[0]?.color} 0 0)`
  const x = (m.d * (0.5 - m.e) - m.c * (0.5 - m.f)) / determinant
  const y = (m.a * (0.5 - m.f) - m.b * (0.5 - m.e)) / determinant
  const radiusX = (0.5 / Math.hypot(m.a, m.b)) * size.width
  const radiusY = (0.5 / Math.hypot(m.c, m.d)) * size.height
  const list = matchFigmaFade(stops).map(({ color, position }) => `${color} ${position * 100}%`)
  const centre = `${x * size.width}px ${y * size.height}px`
  return `radial-gradient(${radiusX}px ${radiusY}px at ${centre}, ${list.join(', ')})`
}
