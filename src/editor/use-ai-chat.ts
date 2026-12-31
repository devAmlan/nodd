import { useEffect, useRef, useState } from 'react'
import { askForStep } from '../agent/agent-api'
import type { Draw } from '../agent/draft'
import type { OwnModel } from '../agent/protocol'
import { runEdit, type EditRequest } from '../agent/run-edit'
import { loadFonts } from '../canvas/load-fonts'
import { createProposal } from '../design/proposal'
import { useEditor, type Editor } from './editor-context'

/** One thing the AI did. */
export type Activity = Parameters<EditRequest['onActivity']>[0]

/** One request and what came of it. */
export type ChatTurn = {
  id: string
  prompt: string
  /** The layers that were selected when it was sent. */
  about: readonly { id: string; name: string }[]
  activities: readonly Activity[]
} & Outcome

type Outcome =
  | { status: 'working'; progress: string }
  | {
      status: 'done'
      reply: string
      changeCount: number
      /** Why it ended early, if it did. */
      stopped: string | null
      /** Only for the visitor's own model, because they are paying for it. */
      cost: { modelName: string; tokens: number } | null
    }

const REMEMBERED = 4
const WAIT_FOR_FONTS = 3000

export function useAiChat() {
  const editor = useEditor()
  const { store } = editor
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const running = useRef<AbortController | null>(null)

  // Leaving the design also stops the work on it.
  useEffect(() => () => running.current?.abort(), [])

  async function send(prompt: string, ownModel: OwnModel | null) {
    if (running.current) return
    const controller = new AbortController()
    running.current = controller
    const id = crypto.randomUUID()
    const { saved, selection } = store.getState()
    const earlier = turns
      .flatMap((turn) => (turn.status === 'done' && turn.reply ? [turn] : []))
      .slice(-REMEMBERED)
      .map(({ prompt, reply }) => ({ prompt, reply }))
    const about = selection.slice(0, 5).flatMap((id) => {
      const node = saved.nodes.get(id)
      return node ? [{ id, name: node.name }] : []
    })
    const activities: Activity[] = []
    const replaceTurn = (outcome: Outcome) =>
      setTurns((current) =>
        current.map((other) =>
          other.id === id ? { id, prompt, about, activities: [...activities], ...outcome } : other,
        ),
      )
    const first: Outcome = { status: 'working', progress: 'Starting' }
    setTurns((current) => [...current, { id, prompt, about, activities: [], ...first }])

    try {
      const result = await runEdit({
        prompt,
        document: saved,
        selection,
        earlier,
        ownModel,
        draw: createDraw(editor),
        ask: askForStep,
        signal: controller.signal,
        onProgress: (progress) => replaceTurn({ status: 'working', progress }),
        onActivity: (activity) => activities.push(activity),
      })
      store.hideAiDraft()
      if (result.changes.length > 0) {
        store.propose(createProposal(saved, prompt, result.changes))
      }
      replaceTurn({
        status: 'done',
        reply: result.reply,
        changeCount: result.changes.length,
        stopped: result.stopped,
        cost: ownModel && result.tokens > 0 ? result : null,
      })
    } catch {
      replaceTurn({
        status: 'done',
        reply: '',
        changeCount: 0,
        stopped: 'Something went wrong. Your design has not changed.',
        cost: null,
      })
    } finally {
      store.hideAiDraft()
      running.current = null
    }
  }

  return { turns, send, stop: () => running.current?.abort() }
}

/** Shows a draft on the canvas and measures it there, since the browser does the layout. */
function createDraw({ store, geometry }: Editor): Draw {
  return async (document) => {
    store.showAiDraft(document)
    await Promise.race([loadFonts([...document.nodes.values()]), wait(WAIT_FOR_FONTS)])
    await nextPaint()
    return geometry.measureAll()
  }
}

/** Browsers do not paint a tab in the background, so this never waits for long. */
function nextPaint(): Promise<void> {
  const painted = new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })
  return Promise.race([painted, wait(200)])
}

function wait(time: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, time))
}
