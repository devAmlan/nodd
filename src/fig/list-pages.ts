import type { Matrix } from '../design/design-node'
import { IDENTITY, multiply, turnedBox, type Box } from '../design/matrix'
import { isRecord } from './is-record'
import { byPosition, readId, readMatrix, readName, type RawRecord } from './raw-node'

export type FigFrame = {
  id: string
  name: string
  kind: 'frame' | 'component' | 'instance'
  width: number
  height: number
  /** Where its top left corner is on the page. */
  corner: { x: number; y: number }
  /** The space it takes up on the page, which differs if the frame is turned. */
  bounds: Box
}

export type FigPage = {
  id: string
  name: string
  frames: FigFrame[]
  /** Layers placed straight on the page, which cannot be picked as a frame. */
  looseLayers: number
}

/** Lists pages, and the frames on each one, in the order Figma shows them. */
export function listPages(nodes: RawRecord[], childrenOf: Map<string, RawRecord[]>): FigPage[] {
  return nodes
    .filter((node) => node.type === 'CANVAS' && node.internalOnly !== true)
    .sort(byPosition)
    .flatMap((page) => {
      const id = readId(page.guid)
      return id ? [{ id, name: readName(page), ...collectFrames(id, childrenOf) }] : []
    })
}

function collectFrames(pageId: string, childrenOf: Map<string, RawRecord[]>) {
  const frames: FigFrame[] = []
  let looseLayers = 0
  const visited = new Set<string>()

  const visit = (parentId: string, toPage: Matrix) => {
    // A damaged file could nest a section inside itself.
    if (visited.has(parentId)) return
    visited.add(parentId)

    // Figma lists the frontmost layer first.
    for (const node of (childrenOf.get(parentId) ?? []).toReversed()) {
      const id = readId(node.guid)
      const frame = id ? readFrame(id, node, toPage) : null
      if (frame) frames.push(frame)
      else if (id && node.type === 'SECTION') visit(id, multiply(toPage, readMatrix(node.transform)))
      else looseLayers += 1
    }
  }

  visit(pageId, IDENTITY)
  return { frames, looseLayers }
}

function readFrame(id: string, node: RawRecord, toPage: Matrix): FigFrame | null {
  const kind = readKind(node)
  const size = node.size
  if (!kind || !isRecord(size)) return null
  if (typeof size.x !== 'number' || typeof size.y !== 'number') return null
  const { x: width, y: height } = size
  const transform = multiply(toPage, readMatrix(node.transform))
  const corner = { x: transform.e, y: transform.f }
  const bounds = turnedBox({ ...corner, width, height, transform })
  return { id, name: readName(node), kind, width, height, corner, bounds }
}

function readKind(node: RawRecord): FigFrame['kind'] | null {
  switch (node.type) {
    case 'FRAME':
      // Figma stores a group as a frame that resizes to fit its contents.
      return node.resizeToFit === true ? null : 'frame'
    case 'SYMBOL':
      return 'component'
    case 'INSTANCE':
      return 'instance'
    default:
      return null
  }
}
