import type {
  Border,
  DesignNode,
  FrameNode,
  Matrix,
  Outline,
  Paint,
  Shadow,
  VectorNode,
} from '../design/design-node'
import { IDENTITY, multiply } from '../design/matrix'
import type { FigContents } from './decode-fig'
import { FigError } from './fig-error'
import { readBlendMode, readColor, readPaints, visiblePaints } from './fig-paint'
import { decodePath, pathBounds, toPathData, transformPath, type PathStep } from './fig-path'
import { readText } from './fig-text'
import { isRecord } from './is-record'
import {
  readId,
  readMatrix,
  readName,
  readNumber,
  readPosition,
  readRecords,
  type RawRecord,
} from './raw-node'

/** Something that could not be brought over exactly, and the layers it affects. */
export type ImportIssue = { message: string; layers: string[] }

export type ConvertedFrame = { nodes: DesignNode[]; issues: ImportIssue[] }

type RawOutline = { path: PathStep[]; fillRule: Outline['fillRule']; styleId: number }

/** Converts a frame and everything in it. Whatever cannot be matched exactly is reported. */
export function convertFrame(
  frameId: string,
  { nodes: rawNodes, blobs }: FigContents,
  childrenOf: Map<string, RawRecord[]>,
): ConvertedFrame {
  const nodes: DesignNode[] = []
  const issues = new Map<string, string[]>()
  const visited = new Set<string>()

  const root = rawNodes.find((node) => readId(node.guid) === frameId)
  if (!root) throw new FigError('That frame is no longer in the file.')
  convert(root, null)
  const rootNode = nodes[0]
  if (rootNode) {
    rootNode.x = 0
    rootNode.y = 0
  }
  return {
    nodes,
    issues: [...issues].map(([message, layers]) => ({ message, layers })),
  }

  function report(raw: RawRecord, message: string) {
    const layers = issues.get(message)
    if (layers) layers.push(readName(raw))
    else issues.set(message, [readName(raw)])
  }

  function childrenOfRaw(raw: RawRecord): RawRecord[] {
    return childrenOf.get(readId(raw.guid) ?? '') ?? []
  }

  function convert(raw: RawRecord, parentId: string | null, offset = { x: 0, y: 0 }) {
    const id = readId(raw.guid)
    // A damaged file could nest a layer inside itself.
    if (!id || visited.has(id)) return
    visited.add(id)
    if (raw.visible === false) {
      report(raw, 'Hidden layers were left out.')
      return
    }

    const base = readBase(raw, id, parentId, offset)
    switch (raw.type) {
      case 'FRAME':
      case 'SYMBOL':
      case 'INSTANCE': {
        const isGroup = raw.resizeToFit === true
        if (raw.type === 'INSTANCE') report(raw, 'The contents of component instances are missing.')
        if (raw.stackMode && raw.stackMode !== 'NONE') {
          report(raw, 'Auto layout was kept as fixed positions.')
        }
        nodes.push({
          ...base,
          ...readBox(raw, base),
          type: 'frame',
          clip: !isGroup && raw.frameMaskDisabled !== true,
        })
        convertChildren(childrenOfRaw(raw), id)
        return
      }
      case 'TEXT':
        nodes.push({ ...base, type: 'text', ...readText(raw, (message) => report(raw, message)) })
        return
      case 'RECTANGLE':
      case 'ROUNDED_RECTANGLE':
      case 'ELLIPSE':
        nodes.push(
          isPlainBox(raw)
            ? {
                ...base,
                ...readBox(raw, base),
                type: raw.type === 'ELLIPSE' ? 'ellipse' : 'rect',
              }
            : readVector(raw, base),
        )
        return
      case 'VECTOR':
      case 'LINE':
      case 'STAR':
      case 'REGULAR_POLYGON':
      case 'BOOLEAN_OPERATION':
        nodes.push(readVector(raw, base))
        return
      default:
        report(raw, `Layer type ${String(raw.type).toLowerCase()} is not supported.`)
    }
  }

  /** In Figma a mask hides itself and cuts out every sibling drawn after it, up to the next mask. */
  function convertChildren(children: RawRecord[], parentId: string) {
    let current: { parentId: string; offset: { x: number; y: number } } | null = null
    for (const child of children) {
      if (child.mask === true && child.visible !== false) {
        const wrapper = readMask(child, parentId)
        if (wrapper) nodes.push(wrapper)
        current = wrapper && {
          parentId: wrapper.id,
          offset: { x: -wrapper.x, y: -wrapper.y },
        }
      } else {
        convert(child, current?.parentId ?? parentId, current?.offset)
      }
    }
  }

  /** Turns a mask into a frame that wraps the layers it cuts out. */
  function readMask(raw: RawRecord, parentId: string): FrameNode | null {
    const id = readId(raw.guid)
    if (!id) return null
    const base = readBase(raw, id, parentId, { x: 0, y: 0 })
    const wrapper: FrameNode = {
      type: 'frame',
      id: `${id}:mask`,
      name: `${base.name} (mask)`,
      parentId,
      order: base.order,
      x: base.x,
      y: base.y,
      width: base.width,
      height: base.height,
      opacity: 1,
      shadows: [],
      fills: [],
      radius: [0, 0, 0, 0],
      clip: true,
    }
    if (raw.maskType === 'LUMINANCE') report(raw, 'Luminance mask was used as a plain outline.')

    const isBox = raw.type === 'RECTANGLE' || raw.type === 'ROUNDED_RECTANGLE'
    if (isBox && !base.transform) return { ...wrapper, radius: readRadius(raw) }

    const outlines = flatten(raw, IDENTITY)
    const bounds = pathBounds(outlines.map(({ path }) => path))
    if (!bounds) {
      report(raw, 'Mask could not be read, so nothing is cut out.')
      return null
    }
    const toWrapper = { ...IDENTITY, e: -bounds.x, f: -bounds.y }
    return {
      ...wrapper,
      ...bounds,
      mask: outlines.map(({ path, fillRule }) => ({
        d: toPathData(transformPath(path, toWrapper)),
        fillRule,
      })),
    }
  }

  /** Every painted outline in a layer and its children, in the space of the layer's parent. */
  function flatten(raw: RawRecord, toParent: Matrix): RawOutline[] {
    if (raw.visible === false) return []
    if (raw.type === 'TEXT') report(raw, 'Text used as a mask was left out.')
    const matrix = multiply(toParent, readMatrix(raw.transform))
    const fills = visiblePaints(raw.fillPaints).length > 0
    // An inside stroke on a filled shape covers nothing new.
    const strokes =
      visiblePaints(raw.strokePaints).length > 0 && !(fills && raw.strokeAlign === 'INSIDE')
    if (strokes && readStrokeClip(raw)) {
      report(raw, 'Inside or outside stroke in a mask was drawn at double width.')
    }
    const own = [
      ...(fills ? readOutlines(raw, 'fillGeometry') : []),
      ...(strokes ? readOutlines(raw, 'strokeGeometry') : []),
    ].map((outline) => ({ ...outline, path: transformPath(outline.path, matrix) }))
    if (raw.type === 'BOOLEAN_OPERATION') return own

    const children = childrenOfRaw(raw)
    const innerMask = children.findIndex((child) => child.mask === true && child.visible !== false)
    if (innerMask >= 0) report(raw, 'A mask inside a mask was simplified to its outline.')
    const shown = innerMask >= 0 ? children.slice(0, innerMask + 1) : children
    return [...own, ...shown.flatMap((child) => flatten(child, matrix))]
  }

  function readBase(
    raw: RawRecord,
    id: string,
    parentId: string | null,
    offset: { x: number; y: number },
  ) {
    const { a, b, c, d, e, f } = readMatrix(raw.transform)
    const size = isRecord(raw.size) ? raw.size : {}
    const isTransformed = [a - 1, b, c, d - 1].some((value) => Math.abs(value) > 1e-5)
    const blendMode = readBlendMode(raw.blendMode, (message) => report(raw, message))
    return {
      id,
      name: readName(raw),
      parentId,
      order: readPosition(raw),
      x: e + offset.x,
      y: f + offset.y,
      width: readNumber(size.x, 0),
      height: readNumber(size.y, 0),
      ...(isTransformed && { transform: { a, b, c, d } }),
      opacity: readNumber(raw.opacity, 1),
      ...(blendMode && { blendMode }),
      ...readEffects(raw),
    }
  }

  function readEffects(raw: RawRecord) {
    const shadows: Shadow[] = []
    const blurs: { layerBlur?: number; backgroundBlur?: number } = {}
    for (const effect of readRecords(raw.effects)) {
      if (effect.visible === false) continue
      const radius = readNumber(effect.radius, 0)
      const offset = isRecord(effect.offset) ? effect.offset : {}
      switch (effect.type) {
        case 'DROP_SHADOW':
        case 'INNER_SHADOW':
          shadows.push({
            kind: effect.type === 'DROP_SHADOW' ? 'drop' : 'inner',
            x: readNumber(offset.x, 0),
            y: readNumber(offset.y, 0),
            blur: radius,
            spread: readNumber(effect.spread, 0),
            color: readColor(effect.color),
          })
          break
        // Figma's radius covers the whole fade, which is twice the CSS blur length.
        case 'FOREGROUND_BLUR':
          blurs.layerBlur = radius / 2
          break
        case 'BACKGROUND_BLUR':
          blurs.backgroundBlur = radius / 2
          break
        default:
          report(raw, `Effect ${String(effect.type).toLowerCase()} is not supported.`)
      }
    }
    return { shadows, ...blurs }
  }

  function readBox(raw: RawRecord, size: { width: number; height: number }) {
    const border = readBorder(raw)
    return {
      fills: readPaints(raw.fillPaints, size, (message) => report(raw, message)),
      radius: readRadius(raw),
      ...(border && { border }),
    }
  }

  function readBorder(raw: RawRecord): Border | null {
    const strokes = visiblePaints(raw.strokePaints)
    const width = readNumber(raw.strokeWeight, 0)
    const stroke = strokes.findLast((paint) => paint.type === 'SOLID')
    if (strokes.length === 0 || width === 0) return null
    if (!stroke) {
      report(raw, 'Gradient or image border on a frame was left out.')
      return null
    }
    if (strokes.length > 1) report(raw, 'Only the top border colour was kept.')
    if (raw.borderStrokeWeightsIndependent === true) {
      report(raw, 'Border sides with different widths were drawn the same.')
    }
    if (hasDashes(raw)) report(raw, 'Dashed border was drawn solid.')
    const align =
      raw.strokeAlign === 'INSIDE' ? 'inside' : raw.strokeAlign === 'OUTSIDE' ? 'outside' : 'center'
    return { color: readColor(stroke.color, readNumber(stroke.opacity, 1)), width, align }
  }

  /** Shapes keep Figma's exact outlines, including strokes, which arrive as filled outlines. */
  function readVector(raw: RawRecord, base: ReturnType<typeof readBase>): VectorNode {
    const reportFor = (message: string) => report(raw, message)
    const data = isRecord(raw.vectorData) ? raw.vectorData : {}
    const overrides = new Map(
      readRecords(data.styleOverrideTable).map((style) => [style.styleID, style]),
    )
    const toPath = ({ path, fillRule, styleId }: RawOutline, paints: unknown) => ({
      d: toPathData(path),
      fillRule,
      fills: withoutImages(
        readPaints(overrides.get(styleId)?.fillPaints ?? paints, base, reportFor),
        reportFor,
      ),
    })
    const strokes = visiblePaints(raw.strokePaints).length > 0
    const fills = visiblePaints(raw.fillPaints).length > 0
    const hasOutline =
      (fills && readRecords(raw.fillGeometry).length > 0) ||
      (strokes && readRecords(raw.strokeGeometry).length > 0)
    if ((fills || strokes) && !hasOutline) report(raw, 'Shape has no outline, so it was left out.')
    const strokeClip = strokes ? readStrokeClip(raw) : null
    if (base.backgroundBlur) report(raw, 'Background blur behind a vector was left out.')
    if (base.shadows.some((shadow) => shadow.kind === 'inner')) {
      report(raw, 'Inner shadow on a vector was left out.')
    }
    return {
      ...base,
      type: 'vector',
      paths: [
        ...readOutlines(raw, 'fillGeometry').map((outline) => toPath(outline, raw.fillPaints)),
        ...(strokes ? readOutlines(raw, 'strokeGeometry') : []).map((outline) => ({
          ...toPath({ ...outline, styleId: 0 }, raw.strokePaints),
          ...(strokeClip && { clip: strokeClip }),
        })),
      ].filter((path) => path.fills.length > 0),
    }
  }

  /** Inside and outside strokes are stored at double width, to be trimmed along the shape's edge. */
  function readStrokeClip(raw: RawRecord): Outline | null {
    if (raw.strokeAlign !== 'INSIDE' && raw.strokeAlign !== 'OUTSIDE') return null
    const shape = readOutlines(raw, 'fillGeometry')
    // An open line has no inside, so Figma centres its stroke.
    if (shape.length === 0) return null
    const d = shape.map(({ path }) => toPathData(path)).join('')
    if (raw.strokeAlign === 'INSIDE') return { d, fillRule: shape[0]?.fillRule ?? 'nonzero' }
    // A huge box with the shape cut out of it leaves only what is outside.
    return { d: `M-1e5-1e5H1e5V1e5H-1e5Z${d}`, fillRule: 'evenodd' }
  }

  function withoutImages(paints: Paint[], reportFor: (message: string) => void): Paint[] {
    const kept = paints.filter((paint) => paint.type !== 'image')
    if (kept.length < paints.length) reportFor('Image fill inside a vector shape was left out.')
    return kept
  }

  function readOutlines(raw: RawRecord, field: 'fillGeometry' | 'strokeGeometry'): RawOutline[] {
    return readRecords(raw[field]).flatMap((entry) => {
      const blob = blobs[readNumber(entry.commandsBlob, -1)]
      const path = blob?.bytes instanceof Uint8Array ? decodePath(blob.bytes) : null
      if (!path) {
        report(raw, 'Part of the shape could not be read.')
        return []
      }
      return [
        {
          path,
          fillRule: entry.windingRule === 'ODD' ? 'evenodd' : 'nonzero',
          styleId: readNumber(entry.styleID, 0),
        },
      ]
    })
  }
}

/** Whether CSS can draw the shape as a plain box. If not, its exact outline is used instead. */
function isPlainBox(raw: RawRecord): boolean {
  const strokes = visiblePaints(raw.strokePaints)
  const arc = isRecord(raw.arcData) ? raw.arcData : {}
  const sweep = readNumber(arc.endingAngle, 2 * Math.PI) - readNumber(arc.startingAngle, 0)
  const isWhole = Math.abs(Math.abs(sweep) - 2 * Math.PI) < 1e-3
  const isPlainStroke =
    strokes.length === 0 ||
    (strokes.length === 1 &&
      strokes[0]?.type === 'SOLID' &&
      raw.borderStrokeWeightsIndependent !== true &&
      !hasDashes(raw))
  return isPlainStroke && (raw.type !== 'ELLIPSE' || (isWhole && !readNumber(arc.innerRadius, 0)))
}

function hasDashes(raw: RawRecord): boolean {
  return Array.isArray(raw.dashPattern) && raw.dashPattern.length > 0
}

function readRadius(raw: RawRecord): FrameNode['radius'] {
  const all = readNumber(raw.cornerRadius, 0)
  return [
    readNumber(raw.rectangleTopLeftCornerRadius, all),
    readNumber(raw.rectangleTopRightCornerRadius, all),
    readNumber(raw.rectangleBottomRightCornerRadius, all),
    readNumber(raw.rectangleBottomLeftCornerRadius, all),
  ]
}
