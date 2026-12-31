import { convertFrame, type ConvertedFrame } from './convert-frame'
import { decodeFig, extractImages, type FigContents } from './decode-fig'
import { FigError } from './fig-error'
import { listPages, type FigPage } from './list-pages'
import { indexNodes, type NodeIndex } from './raw-node'

export type FigRequest = { type: 'open'; file: File } | { type: 'convert'; frameId: string }

export type ImportedFrame = ConvertedFrame & {
  /** Image files by asset ID. */
  images: Map<string, Blob>
}

export type FigResponse =
  | { type: 'opened'; pages: FigPage[] }
  | { type: 'converted'; frame: ImportedFrame }
  | { type: 'failed'; message: string }

type OpenFile = {
  bytes: Uint8Array
  contents: FigContents
  index: NodeIndex
}

// Kept between requests, so choosing another frame does not read the file again.
let openFile: OpenFile | null = null

self.onmessage = async (event: MessageEvent<FigRequest>) => {
  self.postMessage(await respond(event.data))
}

async function respond(request: FigRequest): Promise<FigResponse> {
  try {
    return request.type === 'open' ? await open(request.file) : convert(request.frameId)
  } catch (error) {
    if (error instanceof FigError) return { type: 'failed', message: error.message }
    console.error(error)
    return {
      type: 'failed',
      message: 'This file could not be read. It may be damaged, or use a newer Figma format.',
    }
  }
}

async function open(file: File): Promise<FigResponse> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const contents = decodeFig(bytes)
  const index = indexNodes(contents.nodes)
  const pages = listPages(contents.nodes, index.childrenOf)
  if (pages.length === 0) throw new FigError('This file has no pages.')
  openFile = { bytes, contents, index }
  return { type: 'opened', pages }
}

function convert(frameId: string): FigResponse {
  if (!openFile) throw new FigError('Open a .fig file first.')
  const { nodes, issues } = convertFrame(frameId, openFile.contents.blobs, openFile.index)

  /** The layers that use each image, by asset ID. */
  const wanted = new Map<string, string[]>()
  for (const node of nodes) {
    if (!('fills' in node)) continue
    for (const fill of node.fills) {
      if (fill.type !== 'image') continue
      wanted.set(fill.assetId, [...(wanted.get(fill.assetId) ?? []), node.name])
    }
  }
  const found = extractImages(openFile.bytes, new Set(wanted.keys()))
  const missing = [...wanted].flatMap(([id, layers]) => (found.has(id) ? [] : layers))
  if (missing.length > 0) {
    issues.push({ kind: 'left-out', message: 'Images missing from the file.', layers: missing })
  }

  const images = new Map([...found].map(([id, data]) => [id, new Blob([data.slice()])]))
  return { type: 'converted', frame: { nodes, issues, images } }
}
