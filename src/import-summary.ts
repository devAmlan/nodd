import type { ImportIssue, IssueKind } from './fig/import-issue'
import type { FigFrame } from './fig/list-pages'
import type { LoadedFrame } from './frame-loader'
import type { PickedFrame } from './join-pages'

export type ReviewedFrame = { listed: FigFrame; result: LoadedFrame }

export type Difference = {
  message: string
  layerCount: number
  frames: { id: string; name: string; layers: string[] }[]
}

export type ImportSummary = {
  /** Frames that can be opened, still grouped by page. */
  pages: PickedFrame[][]
  notImported: { id: string; name: string; reason: string }[]
  counts: { label: string; count: number }[]
  leftOut: Difference[]
  simplified: Difference[]
  missingFonts: string[]
}

export function summarizeImport(pages: readonly (readonly ReviewedFrame[])[]): ImportSummary {
  const notImported: ImportSummary['notImported'] = []
  const missingFonts = new Set<string>()
  const opened = pages.map((page) =>
    page.flatMap(({ listed, result }): PickedFrame[] => {
      const { id, name } = listed
      if (result.status === 'failed') {
        notImported.push({ id, name, reason: result.message })
        return []
      }
      if (result.frame.nodes.length === 0) {
        notImported.push({ id, name, reason: 'This frame is hidden in Figma.' })
        return []
      }
      for (const font of result.missingFonts) missingFonts.add(font)
      return [{ listed, frame: result.frame }]
    }),
  )
  const frames = opened.flat()
  return {
    pages: opened,
    notImported,
    counts: countLayers(frames),
    leftOut: collect(frames, 'left-out'),
    simplified: collect(frames, 'simplified'),
    missingFonts: [...missingFonts].sort(),
  }
}

function countLayers(frames: readonly PickedFrame[]): ImportSummary['counts'] {
  const nodes = frames.flatMap(({ frame }) => frame.nodes)
  const count = (...types: string[]) => nodes.filter(({ type }) => types.includes(type)).length
  return [
    { label: 'Text', count: count('text') },
    { label: 'Frames and groups', count: count('frame') },
    { label: 'Shapes', count: count('rect', 'ellipse') },
    { label: 'Vectors', count: count('vector') },
    { label: 'Images', count: new Set(frames.flatMap(({ frame }) => [...frame.images.keys()])).size },
  ].filter((entry) => entry.count > 0)
}

/** The same difference in several frames becomes one entry. */
function collect(frames: readonly PickedFrame[], kind: IssueKind): Difference[] {
  const differences = new Map<string, Difference>()
  const add = (listed: FigFrame, { message, layers }: ImportIssue) => {
    const difference = differences.get(message) ?? { message, layerCount: 0, frames: [] }
    difference.layerCount += layers.length
    difference.frames.push({ id: listed.id, name: listed.name, layers: countNames(layers) })
    differences.set(message, difference)
  }
  for (const { listed, frame } of frames) {
    for (const issue of frame.issues) if (issue.kind === kind) add(listed, issue)
  }
  return [...differences.values()].sort((a, b) => b.layerCount - a.layerCount)
}

function countNames(names: readonly string[]): string[] {
  const counts = new Map<string, number>()
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...counts].map(([name, count]) => (count > 1 ? `${name} (${count})` : name))
}
