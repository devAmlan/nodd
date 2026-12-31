import type { Matrix } from '../design/design-node'

/** One drawing step. Points are x and y pairs, in the order SVG expects them. */
export type PathStep = { letter: 'M' | 'L' | 'Q' | 'C' | 'Z'; points: number[] }

// Each step in a Figma outline is a one-byte code followed by 32-bit floats.
const STEPS: { letter: PathStep['letter']; floats: number }[] = [
  { letter: 'Z', floats: 0 },
  { letter: 'M', floats: 2 },
  { letter: 'L', floats: 2 },
  { letter: 'Q', floats: 4 },
  { letter: 'C', floats: 6 },
]

/** Returns null if the outline is damaged or uses a step we do not know. */
export function decodePath(bytes: Uint8Array): PathStep[] | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const path: PathStep[] = []
  let offset = 0
  while (offset < bytes.length) {
    const step = STEPS[view.getUint8(offset)]
    offset += 1
    if (!step || offset + step.floats * 4 > bytes.length) return null
    const points: number[] = []
    for (let i = 0; i < step.floats; i += 1) {
      points.push(view.getFloat32(offset, true))
      offset += 4
    }
    path.push({ letter: step.letter, points })
  }
  return path
}

export function transformPath(path: PathStep[], m: Matrix): PathStep[] {
  return path.map(({ letter, points }) => ({
    letter,
    points: pairs(points).flatMap(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]),
  }))
}

export function toPathData(path: PathStep[]): string {
  return path
    .map(({ letter, points }) => letter + points.map((n) => Number(n.toFixed(3))).join(' '))
    .join('')
}

/** A box that holds every point. Curves never leave the box around their control points. */
export function pathBounds(paths: PathStep[][]) {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const [x, y] of paths.flat().flatMap((step) => pairs(step.points))) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }
  return left <= right ? { x: left, y: top, width: right - left, height: bottom - top } : null
}

function pairs(points: number[]): [number, number][] {
  const result: [number, number][] = []
  for (let i = 0; i + 1 < points.length; i += 2) result.push([points[i] ?? 0, points[i + 1] ?? 0])
  return result
}
