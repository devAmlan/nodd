import type { BlendMode, GradientPaint, ImagePlacement, Paint } from '../design/design-node'
import type { Report } from './import-issue'
import { isRecord } from './is-record'
import { readMatrix, readNumber, readRecords, type RawRecord } from './raw-node'

type Size = { width: number; height: number }
/** Converts the visible paints, bottom to top. */
export function readPaints(value: unknown, size: Size, report: Report): Paint[] {
  return visiblePaints(value).flatMap((raw): Paint[] => {
    const paint = readPaint(raw, size, report)
    const blendMode = readBlendMode(raw.blendMode, report)
    return paint ? [blendMode ? { ...paint, blendMode } : paint] : []
  })
}

export function visiblePaints(value: unknown): RawRecord[] {
  return readRecords(value).filter(
    (paint) => paint.visible !== false && readNumber(paint.opacity, 1) > 0,
  )
}

function readPaint(raw: RawRecord, size: Size, report: Report): Paint | null {
  const opacity = readNumber(raw.opacity, 1)
  switch (raw.type) {
    case 'SOLID':
      return { type: 'solid', color: readColor(raw.color, opacity) }
    case 'GRADIENT_LINEAR':
      return readGradient('linear', raw, opacity)
    case 'GRADIENT_RADIAL':
      return readGradient('radial', raw, opacity)
    case 'GRADIENT_ANGULAR':
    case 'GRADIENT_DIAMOND': {
      report('simplified', 'Angular or diamond gradient drawn as one solid colour.')
      const stop = readGradient('linear', raw, opacity).stops[0]
      return stop ? { type: 'solid', color: stop.color } : null
    }
    case 'IMAGE':
      return readImage(raw, size, opacity, report)
    default:
      report('left-out', `Fill type ${String(raw.type).toLowerCase()} is not supported, so it was left out.`)
      return null
  }
}

function readGradient(type: GradientPaint['type'], raw: RawRecord, opacity: number): GradientPaint {
  return {
    type,
    toGradient: readMatrix(raw.transform),
    stops: readRecords(raw.stops).map((stop) => ({
      position: readNumber(stop.position, 0),
      color: readColor(stop.color, opacity),
    })),
  }
}

function readImage(raw: RawRecord, size: Size, opacity: number, report: Report): Paint | null {
  const assetId = isRecord(raw.image) ? readImageId(raw.image.hash) : null
  if (!assetId) {
    report('left-out', 'Image could not be found in the file.')
    return null
  }
  if (isRecord(raw.paintFilter)) report('left-out', 'Image adjustments, such as exposure, were left out.')
  if (readNumber(raw.rotation, 0) !== 0) report('left-out', 'Image rotation inside its layer was left out.')
  return { type: 'image', assetId, opacity, placement: readPlacement(raw, size, report) }
}

function readPlacement(raw: RawRecord, size: Size, report: Report): ImagePlacement {
  switch (raw.imageScaleMode) {
    case 'FIT':
      return { mode: 'contain' }
    case 'TILE': {
      const scale = readNumber(raw.scale, 1)
      const width = readNumber(raw.originalImageWidth, 0) * scale
      const height = readNumber(raw.originalImageHeight, 0) * scale
      if (width > 0 && height > 0) return { mode: 'tile', width, height }
      report('simplified', 'Tiled image has no size, so it fills its layer instead.')
      return { mode: 'cover' }
    }
    case 'STRETCH': {
      // The matrix maps the layer's box to the part of the image that shows.
      const m = readMatrix(raw.transform)
      if (Math.abs(m.b) > 1e-4 || Math.abs(m.c) > 1e-4 || m.a <= 0 || m.d <= 0) {
        report('simplified', 'Rotated or flipped image crop was reset to fill its layer.')
        return { mode: 'cover' }
      }
      const width = size.width / m.a
      const height = size.height / m.d
      return { mode: 'crop', x: -m.e * width, y: -m.f * height, width, height }
    }
    default:
      return { mode: 'cover' }
  }
}

function readImageId(hash: unknown): string | null {
  if (typeof hash === 'string') return hash.toLowerCase()
  if (!(hash instanceof Uint8Array)) return null
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function readColor(value: unknown, opacity = 1): string {
  const color = isRecord(value) ? value : {}
  const hex = (channel: number) =>
    Math.round(Math.min(Math.max(channel, 0), 1) * 255)
      .toString(16)
      .padStart(2, '0')
  const alpha = hex(readNumber(color.a, 1) * opacity)
  const rgb = [color.r, color.g, color.b].map((channel) => hex(readNumber(channel, 0))).join('')
  return alpha === 'ff' ? `#${rgb}` : `#${rgb}${alpha}`
}

const BLEND_MODES: Record<string, BlendMode> = {
  MULTIPLY: 'multiply',
  SCREEN: 'screen',
  OVERLAY: 'overlay',
  DARKEN: 'darken',
  LIGHTEN: 'lighten',
  COLOR_DODGE: 'color-dodge',
  COLOR_BURN: 'color-burn',
  HARD_LIGHT: 'hard-light',
  SOFT_LIGHT: 'soft-light',
  DIFFERENCE: 'difference',
  EXCLUSION: 'exclusion',
  HUE: 'hue',
  SATURATION: 'saturation',
  COLOR: 'color',
  LUMINOSITY: 'luminosity',
}

export function readBlendMode(value: unknown, report: Report): BlendMode | undefined {
  if (typeof value !== 'string' || value === 'NORMAL' || value === 'PASS_THROUGH') return undefined
  const mode = BLEND_MODES[value]
  if (!mode) report('simplified', `Blend mode ${value.toLowerCase().replaceAll('_', ' ')} was reset to normal.`)
  return mode
}
