import type { KeyboardEvent, ReactNode } from 'react'
import { Icon } from '../ui/icon'
import type { EditorStore } from './editor-store'

const FIELD_ID = 'ask-ai'

/** Opens the chat and puts the cursor in its field. */
export function focusComposer(store: EditorStore) {
  store.setSidePanel('chat')
  // The field cannot take focus until the chat is showing.
  requestAnimationFrame(() => document.getElementById(FIELD_ID)?.focus())
}

type ComposerProps = {
  value: string
  placeholder: string
  /** What the request will be about, when something is selected. */
  about: ReactNode
  canSend: boolean
  isWorking: boolean
  onChange: (value: string) => void
  onSend: () => void
  onStop: () => void
}

export function Composer(props: ComposerProps) {
  const { value, placeholder, about, canSend, isWorking, onChange, onSend, onStop } = props

  function handleKeyDown(event: KeyboardEvent) {
    // Enter also confirms a word in Japanese, Chinese and Korean typing.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    if (canSend) onSend()
  }

  const button =
    'grid size-8 shrink-0 cursor-pointer place-items-center rounded-full bg-ink text-sheet transition-[background-color,transform] duration-150 ease-out active:scale-95 disabled:cursor-default disabled:bg-ink/10 disabled:text-muted motion-reduce:active:scale-100'
  return (
    <div className="rounded-[1.5rem] border border-line bg-sheet p-1.5 transition-colors duration-150 has-[textarea:focus]:border-nod-ink">
      {about && <div className="flex min-w-0 px-1 pt-0.5 pb-1">{about}</div>}
      <div className="flex items-end gap-1.5">
        <textarea
          id={FIELD_ID}
          aria-label="What should change?"
          placeholder={placeholder}
          rows={1}
          maxLength={4000}
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
          onKeyDown={handleKeyDown}
          className="field-sizing-content block max-h-40 min-h-8 min-w-0 flex-1 resize-none py-1.5 pl-2.5 text-sm outline-none placeholder:text-muted"
        />
        {isWorking ? (
          <button type="button" aria-label="Stop" title="Stop" onClick={onStop} className={button}>
            <Icon name="stop" />
          </button>
        ) : (
          <button
            type="button"
            aria-label="Send"
            title="Send (Enter)"
            disabled={!canSend}
            onClick={onSend}
            className={button}
          >
            <Icon name="send" />
          </button>
        )}
      </div>
    </div>
  )
}
