import { isRecord } from './is-record'
import { readId, readRecords, type NodeIndex, type RawRecord } from './raw-node'

/** The mode chosen for each variable collection, such as Dark or Mobile, by collection ID. */
export type Modes = ReadonlyMap<string, string>

const TEXT_FIELDS = [
  'fontName',
  'fontSize',
  'lineHeight',
  'letterSpacing',
  'textCase',
  'textDecoration',
  'paragraphSpacing',
  'paragraphIndent',
]

const NUMBER_FIELDS: Record<string, string> = {
  STACK_SPACING: 'stackSpacing',
  STACK_COUNTER_SPACING: 'stackCounterSpacing',
  STACK_PADDING_LEFT: 'stackHorizontalPadding',
  STACK_PADDING_TOP: 'stackVerticalPadding',
  STACK_PADDING_RIGHT: 'stackPaddingRight',
  STACK_PADDING_BOTTOM: 'stackPaddingBottom',
  RECTANGLE_TOP_LEFT_CORNER_RADIUS: 'rectangleTopLeftCornerRadius',
  RECTANGLE_TOP_RIGHT_CORNER_RADIUS: 'rectangleTopRightCornerRadius',
  RECTANGLE_BOTTOM_LEFT_CORNER_RADIUS: 'rectangleBottomLeftCornerRadius',
  RECTANGLE_BOTTOM_RIGHT_CORNER_RADIUS: 'rectangleBottomRightCornerRadius',
  CORNER_RADIUS: 'cornerRadius',
  STROKE_WEIGHT: 'strokeWeight',
  BORDER_TOP_WEIGHT: 'borderTopWeight',
  BORDER_RIGHT_WEIGHT: 'borderRightWeight',
  BORDER_BOTTOM_WEIGHT: 'borderBottomWeight',
  BORDER_LEFT_WEIGHT: 'borderLeftWeight',
  FONT_SIZE: 'fontSize',
}

/** Adds the modes a layer sets for itself and everything inside it. */
export function readModes(raw: RawRecord, outer: Modes, index: NodeIndex): Modes {
  const own = isRecord(raw.variableModeBySetMap) ? readRecords(raw.variableModeBySetMap.entries) : []
  if (own.length === 0) return outer
  const modes = new Map(outer)
  for (const { variableSetID, variableModeID } of own) {
    const setId = readId(findShared(variableSetID, index)?.guid)
    const modeId = readId(variableModeID)
    if (setId && modeId) modes.set(setId, modeId)
  }
  return modes
}

/**
 * Fills in what a layer takes from shared styles and variables. The layer keeps a copy of these
 * values, but Figma does not always update it, so the shared value is the right one.
 */
export function applyShared(raw: RawRecord, modes: Modes, index: NodeIndex): RawRecord {
  const styled = applyStyles(raw, modes, index)
  const result = applyVariables(styled, modes, index)
  if (!isRecord(result.textData)) return result
  const table = readRecords(result.textData.styleOverrideTable)
  if (table.length === 0) return result
  const styleOverrideTable = table.map((style) =>
    applyVariables(applyStyles(style, modes, index), modes, index),
  )
  return { ...result, textData: { ...result.textData, styleOverrideTable } }
}

function applyStyles(raw: RawRecord, modes: Modes, index: NodeIndex): RawRecord {
  const result = { ...raw }
  const take = (link: unknown, fields: string[], source = fields) => {
    const found = findShared(link, index)
    if (!found) return
    const style = applyVariables(found, modes, index)
    fields.forEach((field, position) => {
      result[field] = style[source[position] ?? field]
    })
  }
  take(raw.styleIdForText, TEXT_FIELDS)
  take(raw.styleIdForFill, ['fillPaints'])
  // A stroke uses the same kind of colour style as a fill, which keeps its colours as fills.
  take(raw.styleIdForStrokeFill, ['strokePaints'], ['fillPaints'])
  take(raw.styleIdForEffect, ['effects'])
  return result
}

function applyVariables(raw: RawRecord, modes: Modes, index: NodeIndex): RawRecord {
  const result = { ...raw }
  const links = isRecord(raw.variableConsumptionMap)
    ? readRecords(raw.variableConsumptionMap.entries)
    : []
  for (const { variableField, variableData } of links) {
    const value = resolve(variableData, modes, index)
    if (!value) continue
    const field = typeof variableField === 'string' ? NUMBER_FIELDS[variableField] : undefined
    if (field && typeof value.floatValue === 'number') result[field] = value.floatValue
    if (variableField === 'VISIBLE' && typeof value.boolValue === 'boolean') {
      result.visible = value.boolValue
    }
  }
  for (const field of ['fillPaints', 'strokePaints', 'effects']) {
    if (Array.isArray(result[field])) {
      result[field] = readRecords(result[field]).map((item) => applyColor(item, modes, index))
    }
  }
  return result
}

function applyColor(item: RawRecord, modes: Modes, index: NodeIndex): RawRecord {
  const color = resolve(item.colorVar, modes, index)?.colorValue
  const stops = readRecords(item.stops)
  return {
    ...item,
    ...(isRecord(color) && { color }),
    ...(stops.length > 0 && { stops: stops.map((stop) => applyColor(stop, modes, index)) }),
  }
}

/** Follows a link to a variable, which can itself point to another one, to its final value. */
function resolve(data: unknown, modes: Modes, index: NodeIndex): RawRecord | null {
  let current = data
  // Variables that point at each other in a circle must not hang the import.
  for (let step = 0; step < 20; step += 1) {
    const value = isRecord(current) && isRecord(current.value) ? current.value : null
    if (!value) return null
    if (!isRecord(value.alias)) return value
    const variable = findShared(value.alias, index)
    if (!variable) return null
    current = valueInMode(variable, modes, index)
  }
  return null
}

function valueInMode(variable: RawRecord, modes: Modes, index: NodeIndex): unknown {
  const values = isRecord(variable.variableDataValues)
    ? readRecords(variable.variableDataValues.entries)
    : []
  const set = findShared(variable.variableSetID, index)
  const chosen = modes.get(readId(set?.guid) ?? '')
  const inMode = (id: string | null | undefined) =>
    id ? values.find(({ modeID }) => readId(modeID) === id) : undefined
  return (inMode(chosen) ?? inMode(defaultMode(set)) ?? values[0])?.variableData
}

function defaultMode(set: RawRecord | undefined): string | null {
  const position = (mode: RawRecord) =>
    typeof mode.sortPosition === 'string' ? mode.sortPosition : ''
  const [first] = readRecords(set?.variableSetModes).sort((a, b) =>
    position(a) < position(b) ? -1 : 1,
  )
  return readId(first?.id)
}

/** Links point to an ID in this file, or to the key of something from a shared library. */
function findShared(link: unknown, { byId, byKey }: NodeIndex): RawRecord | undefined {
  if (!isRecord(link)) return undefined
  const id = readId(link.guid)
  if (id) return byId.get(id)
  const key = isRecord(link.assetRef) ? link.assetRef.key : undefined
  return typeof key === 'string' ? byKey.get(key) : undefined
}
