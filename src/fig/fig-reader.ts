import type { FigRequest, FigResponse } from './fig-worker'

export type FigReader = {
  send: (request: FigRequest) => Promise<FigResponse>
  /** Stops the work. Promises still waiting never settle. */
  close: () => void
}

/** Reads one .fig file in a worker, so the page never freezes. */
export function createFigReader(): FigReader {
  const worker = new Worker(new URL('./fig-worker.ts', import.meta.url), { type: 'module' })
  // The worker answers in order, so the oldest waiting request gets each response.
  const waiting: ((response: FigResponse) => void)[] = []
  let hasStopped = false
  const stopped: FigResponse = {
    type: 'failed',
    message: 'The file reader stopped unexpectedly. Choose the file again.',
  }

  worker.onmessage = (event: MessageEvent<FigResponse>) => waiting.shift()?.(event.data)
  // Covers the worker failing to load or running out of memory.
  worker.onerror = () => {
    hasStopped = true
    worker.terminate()
    for (const resolve of waiting.splice(0)) resolve(stopped)
  }

  return {
    send: (request) =>
      new Promise((resolve) => {
        if (hasStopped) {
          resolve(stopped)
          return
        }
        waiting.push(resolve)
        worker.postMessage(request)
      }),
    close: () => worker.terminate(),
  }
}
