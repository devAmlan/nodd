import { useEffect, useRef, useState } from 'react'
import { findFreeModel } from '../agent/agent-api'
import { useOwnModel } from '../agent/own-model'
import { useChildren } from '../canvas/design-source'
import { Icon } from '../ui/icon'
import { NoddCharacter } from '../ui/nodd-character'
import { ChatTurn } from './chat-turn'
import { Composer, focusComposer } from './composer'
import { useEditor, useEditorState } from './editor-context'
import { LayerChip } from './layer-chip'
import { ModelSettings } from './model-settings'
import { ReviewPanel } from './review-panel'
import { useAiChat } from './use-ai-chat'

type FreeModel =
  | { status: 'loading' }
  | { status: 'ready'; name: string | null }
  | { status: 'failed'; error: string }

const RETRY_AFTER = 4000

const IDEAS = {
  empty: ['Design a pricing page', 'Design a sign-in screen for a phone'],
  started: ['Make the main button stand out', 'Fix text that is hard to read', 'Even out the spacing'],
}

/** Where the user asks AI for changes and reviews what it suggests. */
export function ChatPanel({ isHidden }: { isHidden: boolean }) {
  const { store } = useEditor()
  const { turns, send, stop } = useAiChat()
  const [prompt, setPrompt] = useState('')
  const [isChoosing, setIsChoosing] = useState(false)
  const [freeModel, setFreeModel] = useState<FreeModel>({ status: 'loading' })
  const ownModel = useOwnModel()
  const review = useEditorState('review')
  const selection = useEditorState('selection')
  const document = useEditorState('document')
  const isEmpty = useChildren(null).length === 0
  const stream = useRef<HTMLDivElement>(null)

  // The server can start later than the page, so this keeps trying until it answers.
  useEffect(() => {
    let timer: number | undefined
    let isGone = false
    async function look() {
      try {
        const name = await findFreeModel()
        if (!isGone) setFreeModel({ status: 'ready', name })
      } catch (error) {
        if (isGone) return
        setFreeModel({ status: 'failed', error: error instanceof Error ? error.message : '' })
        timer = window.setTimeout(() => void look(), RETRY_AFTER)
      }
    }
    void look()
    return () => {
      isGone = true
      window.clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    stream.current?.scrollTo({ top: stream.current.scrollHeight })
  }, [turns, isHidden])

  const isWorking = turns.at(-1)?.status === 'working'
  const isReviewing = [...(review?.statuses.values() ?? [])].includes('pending')
  const hasModel = ownModel !== null || (freeModel.status === 'ready' && freeModel.name !== null)
  const first = document.nodes.get(selection[0] ?? '')

  function handleSend() {
    setPrompt('')
    void send(prompt.trim(), ownModel)
  }

  return (
    <section aria-label="Ask AI" className={isHidden ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
      <div ref={stream} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-4 pb-6">
        {turns.length === 0 ? (
          <div className="mt-auto">
            <h2 className="font-medium text-balance">What should change?</h2>
            <p className="mt-1 text-sm text-pretty text-muted">
              Ask about the whole design, or select a layer first. Nothing changes until you accept
              it.
            </p>
            <ul className="mt-3 flex flex-col items-start gap-1.5">
              {IDEAS[isEmpty ? 'empty' : 'started'].map((idea) => (
                <li key={idea}>
                  <button
                    type="button"
                    onClick={() => {
                      setPrompt(idea)
                      focusComposer(store)
                    }}
                    className="min-h-8 cursor-pointer rounded-full border border-line px-3 py-1 text-left text-ui hover:bg-ink/5"
                  >
                    {idea}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            <ol aria-live="polite" className="space-y-7">
              {turns.map((turn) => (
                <ChatTurn key={turn.id} turn={turn} />
              ))}
            </ol>
            {review && (
              <div className="mt-4">
                <ReviewPanel review={review} />
              </div>
            )}
          </>
        )}
      </div>

      <div className="shrink-0 px-3 pb-2.5">
        <NoddCharacter isBusy={isWorking} className="ml-4 -mb-[2px] size-8" />
        <Composer
          value={prompt}
          placeholder={isReviewing ? 'Accept or reject the suggestions first' : 'Ask for a change'}
          about={
            !first || isWorking || isReviewing ? null : selection.length > 1 ? (
              <span className="rounded-full bg-nod-soft px-2 text-xs leading-6 font-medium text-nod-ink">
                {selection.length} layers
              </span>
            ) : (
              <LayerChip id={first.id} name={first.name} />
            )
          }
          canSend={hasModel && !isWorking && !isReviewing && prompt.trim() !== ''}
          isWorking={isWorking}
          onChange={setPrompt}
          onSend={handleSend}
          onStop={stop}
        />
        <div className="mt-1 flex min-h-7 justify-end">
          <button
            type="button"
            title="Choose the model"
            disabled={isWorking}
            onClick={() => setIsChoosing(true)}
            className="flex h-7 min-w-0 cursor-pointer items-center gap-1 rounded-full pr-1.5 pl-2.5 text-xs text-muted enabled:hover:bg-ink/5 enabled:hover:text-ink disabled:cursor-default"
          >
            <span className="truncate">
              {ownModel
                ? ownModel.model
                : freeModel.status === 'ready' && freeModel.name
                  ? `${freeModel.name}, free`
                  : 'Use my model'}
            </span>
            <Icon name="down" className="size-3" />
          </button>
        </div>
        {!ownModel && freeModel.status === 'failed' && (
          <p role="alert" className="px-2.5 pb-1 text-xs text-alert-ink">
            {freeModel.error}
          </p>
        )}
        {!ownModel && freeModel.status === 'ready' && (
          <p className="px-2.5 pb-1 text-xs text-pretty text-muted">
            {freeModel.name
              ? 'Google may use what you send to improve its products, and people may read it.'
              : 'There is no free model here yet. Add your own to start.'}
          </p>
        )}
      </div>
      {isChoosing && (
        <ModelSettings
          freeModelName={freeModel.status === 'ready' ? freeModel.name : null}
          onClose={() => setIsChoosing(false)}
        />
      )}
    </section>
  )
}
