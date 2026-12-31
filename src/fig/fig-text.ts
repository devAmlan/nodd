import type { TextNode, TextRun, TextStyle } from '../design/design-node'
import { readColor, visiblePaints } from './fig-paint'
import type { Report } from './import-issue'
import { isRecord } from './is-record'
import { readNumber, readRecords, type RawRecord } from './raw-node'

const WEIGHTS: [RegExp, number][] = [
  [/thin|hairline/i, 100],
  [/(extra|ultra) ?light/i, 200],
  [/light/i, 300],
  [/medium/i, 500],
  [/(semi|demi) ?bold/i, 600],
  [/(extra|ultra) ?bold/i, 800],
  [/bold/i, 700],
  [/black|heavy/i, 900],
]

export function readText(
  node: RawRecord,
  report: Report,
): Pick<TextNode, 'runs' | 'paragraphSpacing' | 'align' | 'verticalAlign' | 'wrap'> {
  if (visiblePaints(node.strokePaints).length > 0) report('left-out', 'Text outline was left out.')
  if (readNumber(node.paragraphIndent, 0)) report('left-out', 'Paragraph indent was left out.')
  return {
    runs: readRuns(node, report),
    paragraphSpacing: readNumber(node.paragraphSpacing, 0),
    align: readAlign(node.textAlignHorizontal),
    verticalAlign: readVerticalAlign(node.textAlignVertical),
    wrap: node.textAutoResize !== 'WIDTH_AND_HEIGHT',
  }
}

/** Splits the text wherever its style changes. */
function readRuns(node: RawRecord, report: Report): TextRun[] {
  const data = isRecord(node.textData) ? node.textData : {}
  const text = typeof data.characters === 'string' ? data.characters : ''
  // One style number per character. Characters past the end of the list use the base style, 0.
  const styleIds: unknown[] = Array.isArray(data.characterStyleIDs) ? data.characterStyleIDs : []
  const overrides = new Map(
    readRecords(data.styleOverrideTable).map((style) => [style.styleID, style]),
  )
  if (readRecords(data.lines).some((line) => line.lineType && line.lineType !== 'PLAIN')) {
    report('left-out', 'List bullets or numbers were left out.')
  }

  const runs: TextRun[] = []
  let start = 0
  for (let end = 1; end <= text.length; end += 1) {
    const styleId = styleIds[start] ?? 0
    if (end < text.length && (styleIds[end] ?? 0) === styleId) continue
    const style = readStyle({ ...node, ...overrides.get(styleId) }, node, report)
    runs.push({ text: text.slice(start, end), style })
    start = end
  }
  return runs
}

function readStyle(style: RawRecord, node: RawRecord, report: Report): TextStyle {
  const font = isRecord(style.fontName) ? style.fontName : {}
  const family = typeof font.family === 'string' ? font.family : 'sans-serif'
  const styleName = typeof font.style === 'string' ? font.style : 'Regular'
  const metrics = readFontMetrics(node, family, styleName)
  const fontSize = readNumber(style.fontSize, 12)
  return {
    fontFamily: family,
    fontWeight: metrics.weight ?? WEIGHTS.find(([name]) => name.test(styleName))?.[1] ?? 400,
    italic: /italic|oblique/i.test(styleName),
    fontSize,
    lineHeight: readLineHeight(style.lineHeight, fontSize, metrics.lineHeight),
    letterSpacing: readLetterSpacing(style.letterSpacing, fontSize),
    decoration: readDecoration(style.textDecoration),
    textCase: readCase(style.textCase),
    color: readTextColor(style.fillPaints, report),
  }
}

/** Figma stores what it measured from the font, so we can match it without having the font. */
function readFontMetrics(node: RawRecord, family: string, styleName: string) {
  const derived = isRecord(node.derivedTextData) ? node.derivedTextData : {}
  const entry = readRecords(derived.fontMetaData).find(
    ({ key }) => isRecord(key) && key.family === family && key.style === styleName,
  )
  return {
    weight: typeof entry?.fontWeight === 'number' ? entry.fontWeight : null,
    lineHeight: readNumber(entry?.fontLineHeight, 1.2),
  }
}

function readLineHeight(value: unknown, fontSize: number, natural: number): number {
  const amount = isRecord(value) ? readNumber(value.value, 100) : 100
  const units = isRecord(value) ? value.units : 'PERCENT'
  if (units === 'PIXELS') return amount
  // Figma rounds line heights that it works out itself.
  if (units === 'RAW') return Math.round(amount * fontSize)
  // A percentage is of the font's natural line height, not its size.
  return Math.round((amount / 100) * natural * fontSize)
}

function readLetterSpacing(value: unknown, fontSize: number): number {
  if (!isRecord(value)) return 0
  const amount = readNumber(value.value, 0)
  return value.units === 'PIXELS' ? amount : (amount / 100) * fontSize
}

function readTextColor(value: unknown, report: Report): string {
  const paints = visiblePaints(value)
  const solid = paints.findLast((paint) => paint.type === 'SOLID')
  if (paints.length > 1 || (paints.length === 1 && !solid)) {
    report('simplified', 'Text with a gradient, image or several fills was drawn in one colour.')
  }
  if (solid) return readColor(solid.color, readNumber(solid.opacity, 1))
  const stop = readRecords(paints[0]?.stops)[0]
  return stop ? readColor(stop.color) : '#00000000'
}

function readAlign(value: unknown): TextNode['align'] {
  switch (value) {
    case 'CENTER':
      return 'center'
    case 'RIGHT':
      return 'right'
    case 'JUSTIFIED':
      return 'justify'
    default:
      return 'left'
  }
}

function readVerticalAlign(value: unknown): TextNode['verticalAlign'] {
  if (value === 'CENTER') return 'center'
  return value === 'BOTTOM' ? 'bottom' : 'top'
}

function readDecoration(value: unknown): TextStyle['decoration'] {
  if (value === 'UNDERLINE') return 'underline'
  return value === 'STRIKETHROUGH' ? 'line-through' : 'none'
}

function readCase(value: unknown): TextStyle['textCase'] {
  switch (value) {
    case 'UPPER':
      return 'uppercase'
    case 'LOWER':
      return 'lowercase'
    case 'TITLE':
      return 'capitalize'
    default:
      return 'none'
  }
}
