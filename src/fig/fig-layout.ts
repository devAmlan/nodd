import type { Layout, Sizing, TextNode } from '../design/design-node'
import { visiblePaints } from './fig-paint'
import { isRecord } from './is-record'
import type { Layer } from './layer-tree'
import { readNumber, type RawRecord } from './raw-node'

/** Reads a frame's auto layout, or null if its children sit at fixed positions. */
export function readLayout({ raw, children }: Layer): Layout | null {
  if (raw.stackMode !== 'HORIZONTAL' && raw.stackMode !== 'VERTICAL') return null
  const isRow = raw.stackMode === 'HORIZONTAL'
  const all = readNumber(raw.stackPadding, 0)
  const border = (side: unknown) =>
    raw.bordersTakeSpace === true && raw.strokeAlign !== 'OUTSIDE' && hasStroke(raw)
      ? readNumber(side, readNumber(raw.strokeWeight, 0)) * (raw.strokeAlign === 'CENTER' ? 0.5 : 1)
      : 0
  const gap = readNumber(raw.stackSpacing, 0)
  const layout: Layout = {
    direction: isRow ? 'row' : 'column',
    gap,
    padding: [
      readNumber(raw.stackVerticalPadding, all) + border(raw.borderTopWeight),
      readNumber(raw.stackPaddingRight, all) + border(raw.borderRightWeight),
      readNumber(raw.stackPaddingBottom, all) + border(raw.borderBottomWeight),
      readNumber(raw.stackHorizontalPadding, all) + border(raw.borderLeftWeight),
    ],
    justify: readJustify(raw.stackPrimaryAlignItems),
    align: readAlign(raw.stackCounterAlignItems),
    ...(raw.stackWrap === 'WRAP' && {
      wrap: {
        gap: readNumber(raw.stackCounterSpacing, gap),
        spread: raw.stackCounterAlignContent === 'SPACE_BETWEEN',
      },
    }),
    firstOnTop: raw.stackReverseZIndex === true,
  }
  if (layout.justify !== 'space-between') return layout

  // The space is worked out, so the stored gap does not count.
  const spread = { ...layout, gap: 0 }
  const inFlow = children.map((child) => child.raw).filter(isInFlow)
  if (layout.wrap || inFlow.length < 2 || raw.stackPrimarySizing !== 'FIXED') return spread
  // Figma overlaps children that do not fit. CSS would let them run over the end instead.
  const axis = isRow ? 'x' : 'y'
  const [top, right, bottom, left] = layout.padding
  const free =
    readSize(raw, axis) -
    (isRow ? left + right : top + bottom) -
    inFlow.reduce((total, child) => total + readSize(child, axis), 0)
  return free < -1 && !inFlow.some((child) => fills(child, axis, layout))
    ? { ...layout, justify: 'start', gap: free / (inFlow.length - 1) }
    : spread
}

function readSize(raw: RawRecord, axis: 'x' | 'y'): number {
  return isRecord(raw.size) ? readNumber(raw.size[axis], 0) : 0
}

function readJustify(value: unknown): Layout['justify'] {
  switch (value) {
    case 'CENTER':
      return 'center'
    case 'MAX':
      return 'end'
    // The older name for the same setting. The true "evenly" is SPACE_EVENLY_CSS.
    case 'SPACE_EVENLY':
    case 'SPACE_BETWEEN':
      return 'space-between'
    case 'SPACE_AROUND':
      return 'space-around'
    case 'SPACE_EVENLY_CSS':
      return 'space-evenly'
    default:
      return 'start'
  }
}

function readAlign(value: unknown): Layout['align'] {
  switch (value) {
    case 'CENTER':
      return 'center'
    case 'MAX':
      return 'end'
    case 'BASELINE':
      return 'baseline'
    default:
      return 'start'
  }
}

/** How a layer gets its size: from itself, its contents, or the auto layout it sits in. */
export function readSizing(
  { raw, children }: Layer,
  layout: Layout | null,
  parent: { layout: Layout; sizing: { width: Sizing; height: Sizing } } | null,
): { width: Sizing; height: Sizing } {
  // Outside auto layout nothing depends on the size of text, so Figma's exact box is kept.
  if (!parent && raw.type === 'TEXT') return { width: 'fixed', height: 'fixed' }

  const read = (axis: 'x' | 'y'): Sizing => {
    const isAlong = parent !== null && (parent.layout.direction === 'row') === (axis === 'x')
    const parentHugs = parent?.sizing[axis === 'x' ? 'width' : 'height'] === 'hug'
    // A parent that hugs has no space left to share out.
    if (parent && fills(raw, axis, parent.layout) && !(isAlong && parentHugs)) return 'fill'
    if (!wantsHug(raw, axis)) return 'fixed'
    if (!layout) return 'hug'
    // With nothing inside to hug, Figma keeps the size the frame already has.
    const inFlow = children.map((child) => child.raw).filter(isInFlow)
    return inFlow.every((child) => fills(child, axis, layout)) ? 'fixed' : 'hug'
  }
  return { width: read('x'), height: read('y') }
}

/** Whether a layer takes the space its parent has left. Hugging its own contents comes first. */
function fills(raw: RawRecord, axis: 'x' | 'y', parentLayout: Layout): boolean {
  if (wantsHug(raw, axis)) return false
  return (parentLayout.direction === 'row') === (axis === 'x')
    ? readNumber(raw.stackChildPrimaryGrow, 0) > 0
    : raw.stackChildAlignSelf === 'STRETCH'
}

function wantsHug(raw: RawRecord, axis: 'x' | 'y'): boolean {
  if (raw.type === 'TEXT') {
    return (
      raw.textAutoResize === 'WIDTH_AND_HEIGHT' || (axis === 'y' && raw.textAutoResize === 'HEIGHT')
    )
  }
  if (raw.stackMode !== 'HORIZONTAL' && raw.stackMode !== 'VERTICAL') return false
  // Figma leaves out its defaults: hug along the direction, fixed across it.
  return (raw.stackMode === 'HORIZONTAL') === (axis === 'x')
    ? raw.stackPrimarySizing !== 'FIXED'
    : raw.stackCounterSizing !== undefined && raw.stackCounterSizing !== 'FIXED'
}

function isInFlow(raw: RawRecord): boolean {
  return raw.visible !== false && raw.stackPositioning !== 'ABSOLUTE'
}

function hasStroke(raw: RawRecord): boolean {
  return visiblePaints(raw.strokePaints).length > 0
}

/** The space a border outside the layer needs, when its parent makes room for borders. */
export function readMargin(raw: RawRecord, parent: RawRecord): number {
  if (parent.bordersTakeSpace !== true || !hasStroke(raw)) return 0
  const weight = readNumber(raw.strokeWeight, 0)
  if (raw.strokeAlign === 'OUTSIDE') return weight
  return raw.strokeAlign === 'CENTER' ? weight / 2 : 0
}

export function readLimits(raw: RawRecord): TextNode['limits'] | null {
  const read = (field: unknown, axis: 'x' | 'y') => {
    const value = isRecord(field) && isRecord(field.value) ? field.value : {}
    const limit = readNumber(value[axis], 0)
    return limit > 0 && limit < 1e6 ? limit : undefined
  }
  const minWidth = read(raw.minSize, 'x')
  const minHeight = read(raw.minSize, 'y')
  const maxWidth = read(raw.maxSize, 'x')
  const maxHeight = read(raw.maxSize, 'y')
  if (!minWidth && !minHeight && !maxWidth && !maxHeight) return null
  // Unset limits are left out, so they cannot cancel other styles.
  return {
    ...(minWidth && { minWidth }),
    ...(minHeight && { minHeight }),
    ...(maxWidth && { maxWidth }),
    ...(maxHeight && { maxHeight }),
  }
}
