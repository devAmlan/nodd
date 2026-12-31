import { loadFonts } from './canvas/load-fonts'
import type { FigReader } from './fig/fig-reader'
import type { ImportedFrame } from './fig/fig-worker'

export type LoadedFrame =
  | { status: 'converted'; frame: ImportedFrame; missingFonts: string[] }
  | { status: 'failed'; message: string }

export type FrameLoader = {
  load: (frameId: string) => Promise<LoadedFrame>
  /** Waits its turn, so a frame someone clicks is never stuck behind a list of thumbnails. */
  loadInTurn: (frameId: string, signal: AbortSignal) => Promise<LoadedFrame | null>
}

/** Converts each frame once, however many places show it. */
export function createFrameLoader(reader: FigReader): FrameLoader {
  const loaded = new Map<string, Promise<LoadedFrame>>()
  let lastTurn: Promise<unknown> = Promise.resolve()

  function load(frameId: string): Promise<LoadedFrame> {
    let request = loaded.get(frameId)
    if (!request) {
      request = convert(reader, frameId)
      loaded.set(frameId, request)
    }
    return request
  }

  return {
    load,
    loadInTurn: (frameId, signal) => {
      const turn = lastTurn.then(() => (signal.aborted ? null : load(frameId)))
      lastTurn = turn
      return turn
    },
  }
}

async function convert(reader: FigReader, frameId: string): Promise<LoadedFrame> {
  const response = await reader.send({ type: 'convert', frameId })
  switch (response.type) {
    case 'converted':
      return {
        status: 'converted',
        frame: response.frame,
        missingFonts: await loadFonts(response.frame.nodes),
      }
    case 'failed':
      return { status: 'failed', message: response.message }
    case 'opened':
      return { status: 'failed', message: 'This frame could not be read.' }
  }
}
