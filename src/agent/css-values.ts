import type { GradientPaint, Shadow } from '../design/design-node'

let painter: CanvasRenderingContext2D | null = null

/** Any CSS colour as #rrggbb or #rrggbbaa, or null if it is not one. */
export function toHex(value: string): string | null {
  // These are valid CSS, but only mean something next to other styles.
  const isRelative = /^(initial|inherit|unset|revert|revert-layer|currentcolor)$/i.test(value)
  if (isRelative || !CSS.supports('color', value)) return null
  painter ??= document.createElement('canvas').getContext('2d')
  if (!painter) return null
  painter.fillStyle = '#000000'
  // The browser writes back what it understood, as #rrggbb or rgba().
  painter.fillStyle = value
  if (painter.fillStyle.startsWith('#')) return painter.fillStyle
  const parts = painter.fillStyle.match(/[\d.]+/g)?.map(Number)
  if (!parts || parts.length !== 4) return null
  const [red = 0, green = 0, blue = 0, alpha = 0] = parts
  return `#${[red, green, blue, alpha * 255].map(toByte).join('')}`
}

function toByte(value: number): string {
  return Math.round(value).toString(16).padStart(2, '0')
}

/** Splits at a separator, but not inside brackets such as rgb(0, 0, 0). */
function splitOutside(text: string, separator: ',' | ' '): string[] {
  const parts = ['']
  let depth = 0
  for (const char of text) {
    if (char === '(') depth += 1
    if (char === ')') depth -= 1
    if (char === separator && depth === 0) parts.push('')
    else parts.push((parts.pop() ?? '') + char)
  }
  return parts.map((part) => part.trim()).filter((part) => part !== '')
}

/** Reads a CSS box-shadow, or returns null if it cannot be read. */
export function readShadows(value: string): Shadow[] | null {
  if (value === '' || value === 'none') return []
  const shadows = splitOutside(value, ',').map((text): Shadow | null => {
    const words = splitOutside(text, ' ')
    const lengths = words.filter((word) => /^-?[\d.]+(px)?$/.test(word)).map(Number.parseFloat)
    const rest = words.filter((word) => word !== 'inset' && !/^-?[\d.]+(px)?$/.test(word))
    const color = toHex(rest[0] ?? '#000000')
    const [x, y, blur = 0, spread = 0] = lengths
    if (x === undefined || y === undefined || !color || rest.length > 1 || blur < 0) return null
    return { kind: words.includes('inset') ? 'inner' : 'drop', x, y, blur, spread, color }
  })
  return shadows.some((shadow) => shadow === null) ? null : shadows.filter((shadow) => shadow !== null)
}

const SIDES: Record<string, number> = { top: 0, right: 90, bottom: 180, left: 270 }

/** Reads a simple CSS gradient. The size sets how a slanted one runs, when it is known. */
export function readGradient(
  value: string,
  size: { width: number; height: number } | null,
): GradientPaint | null {
  const match = /^(linear|radial)-gradient\((.*)\)$/s.exec(value)
  if (!match) return null
  const type = match[1] === 'radial' ? 'radial' : 'linear'
  const parts = splitOutside(match[2] ?? '', ',')
  const first = parts[0] ?? ''
  const hasShape = !toHex(splitOutside(first, ' ')[0] ?? '')
  const stops = readStops(hasShape ? parts.slice(1) : parts)
  if (!stops) return null
  if (type === 'radial') {
    return { type, stops, toGradient: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 } }
  }
  const angle = hasShape ? readAngle(first) : 180
  if (angle === null) return null
  const { width, height } = size ?? { width: 1, height: 1 }
  const x = Math.sin((angle * Math.PI) / 180) * width
  const y = -Math.cos((angle * Math.PI) / 180) * height
  // The line passes through the centre, and reaches 0 and 1 level with the corners.
  const total = Math.abs(x) + Math.abs(y) || 1
  const a = x / total
  const c = y / total
  return { type, stops, toGradient: { a, b: -c, c, d: a, e: 0.5 - (a + c) / 2, f: 0.5 - (a - c) / 2 } }
}

function readAngle(text: string): number | null {
  const degrees = /^(-?[\d.]+)deg$/.exec(text)?.[1]
  if (degrees !== undefined) return Number(degrees)
  const sides = text.replace(/^to /, '').split(' ').map((side) => SIDES[side])
  const [first, second] = sides
  if (!text.startsWith('to ') || first === undefined) return null
  if (sides.length === 1) return first
  if (second === undefined) return null
  // Top and left meet at 315, not halfway between 0 and 270.
  return Math.abs(first - second) > 180 ? 315 : (first + second) / 2
}

function readStops(parts: string[]): GradientPaint['stops'] | null {
  if (parts.length < 2) return null
  const stops = parts.map((part, index) => {
    const [color = '', position] = splitOutside(part, ' ')
    const percent = /^(-?[\d.]+)%$/.exec(position ?? '')?.[1]
    if (position !== undefined && percent === undefined) return null
    const hex = toHex(color)
    return hex && {
      color: hex,
      position: percent === undefined ? index / (parts.length - 1) : Number(percent) / 100,
    }
  })
  const read = stops.filter((stop) => stop !== null && stop !== '')
  return read.length === stops.length ? read : null
}
