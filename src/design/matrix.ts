import type { LinearTransform, Matrix } from './design-node'

export const IDENTITY: Matrix = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }

/** The matrix that applies `inner` first, then `outer`. */
export function multiply(outer: Matrix, inner: Matrix): Matrix {
  return {
    a: outer.a * inner.a + outer.c * inner.b,
    b: outer.b * inner.a + outer.d * inner.b,
    c: outer.a * inner.c + outer.c * inner.d,
    d: outer.b * inner.c + outer.d * inner.d,
    e: outer.a * inner.e + outer.c * inner.f + outer.e,
    f: outer.b * inner.e + outer.d * inner.f + outer.f,
  }
}

/** Returns null for a matrix that flattens everything onto a line or point. */
export function invert(m: Matrix): Matrix | null {
  const determinant = m.a * m.d - m.b * m.c
  if (Math.abs(determinant) < 1e-12) return null
  return {
    a: m.d / determinant,
    b: -m.b / determinant,
    c: -m.c / determinant,
    d: m.a / determinant,
    e: (m.c * m.f - m.d * m.e) / determinant,
    f: (m.b * m.e - m.a * m.f) / determinant,
  }
}

export type Box = { x: number; y: number; width: number; height: number }

/** The upright box around a shape that is turned about its top left corner. */
export function turnedBox({
  x,
  y,
  width,
  height,
  transform,
}: Box & { transform?: LinearTransform }): Box {
  const { a, b, c, d } = transform ?? IDENTITY
  const xs = [0, a * width, c * height, a * width + c * height]
  const ys = [0, b * width, d * height, b * width + d * height]
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  return {
    x: x + left,
    y: y + top,
    width: Math.max(...xs) - left,
    height: Math.max(...ys) - top,
  }
}
