import type { TextNode, TextRun, TextStyle } from '../design/design-node'

export function textOf(node: TextNode): string {
  return node.runs.map(({ text }) => text).join('')
}

/** Puts new text into a node. The part that changed takes the style of the text just before it. */
export function replaceText(runs: readonly TextRun[], next: string): TextRun[] {
  const old = runs.map(({ text }) => text).join('')
  const limit = Math.min(old.length, next.length)
  let start = 0
  while (start < limit && old[start] === next[start]) start += 1
  let end = 0
  while (end < limit - start && old.at(-1 - end) === next.at(-1 - end)) end += 1

  const inserted = next.slice(start, next.length - end)
  const style = styleAt(runs, start)
  if (!style) return []
  const parts = [
    ...sliceRuns(runs, 0, start),
    { text: inserted, style },
    ...sliceRuns(runs, old.length - end, old.length),
  ].filter(({ text }) => text !== '')
  return parts.length > 0 ? joinSame(parts) : [{ text: '', style }]
}

function styleAt(runs: readonly TextRun[], position: number): TextStyle | undefined {
  let end = 0
  for (const { text, style } of runs) {
    end += text.length
    if (position <= end) return style
  }
  return runs.at(-1)?.style
}

function sliceRuns(runs: readonly TextRun[], from: number, to: number): TextRun[] {
  let start = 0
  return runs.map(({ text, style }) => {
    const part = text.slice(Math.max(0, from - start), Math.max(0, to - start))
    start += text.length
    return { text: part, style }
  })
}

function joinSame(runs: TextRun[]): TextRun[] {
  return runs.reduce<TextRun[]>((joined, run) => {
    const last = joined.at(-1)
    if (last?.style !== run.style) return [...joined, run]
    return [...joined.slice(0, -1), { text: last.text + run.text, style: run.style }]
  }, [])
}

/** Changes the style of all the text in a node. */
export function restyleText(node: TextNode, change: Partial<TextStyle>): TextRun[] {
  return node.runs.map(({ text, style }) => ({
    text,
    style: {
      ...style,
      // Keeps the line spacing in proportion, unless it is being set as well.
      ...(change.fontSize !== undefined &&
        style.fontSize > 0 && {
          lineHeight: Math.round((style.lineHeight / style.fontSize) * change.fontSize),
        }),
      ...change,
    },
  }))
}
