import { useId, useState, type FormEvent } from 'react'
import { testModel } from '../agent/agent-api'
import { setOwnModel, useOwnModel } from '../agent/own-model'
import type { OwnModel, ProviderName } from '../agent/protocol'
import { Dialog } from '../ui/dialog'

const PROVIDERS: { name: ProviderName; label: string; model: string }[] = [
  { name: 'google', label: 'Gemini', model: 'gemini-3.8-flash' },
  { name: 'openai', label: 'OpenAI', model: 'gpt-5.6' },
  { name: 'anthropic', label: 'Anthropic', model: 'claude-opus-5-6' },
  { name: 'openrouter', label: 'OpenRouter', model: '' },
]

type ModelSettingsProps = { freeModelName: string | null; onClose: () => void }

export function ModelSettings({ freeModelName, onClose }: ModelSettingsProps) {
  const current = useOwnModel()
  const [draft, setDraft] = useState<OwnModel>(
    current ?? { provider: 'google', model: PROVIDERS[0]?.model ?? '', key: '' },
  )
  const [isTesting, setIsTesting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const id = useId()
  const isComplete = draft.model.trim() !== '' && draft.key.trim() !== ''

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!isComplete || isTesting) return
    setIsTesting(true)
    setError(null)
    try {
      const { works, message } = await testModel(draft)
      if (works) {
        setOwnModel(draft)
        onClose()
      } else {
        setError(message)
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'The model could not be tested.')
    } finally {
      setIsTesting(false)
    }
  }

  const field =
    'h-9 w-full rounded-lg bg-chrome/70 px-3 text-sm outline-none focus:outline-2 focus:outline-nod-ink'
  return (
    <Dialog labelledBy={id} onCancel={onClose}>
      <h2 id={id} className="text-lg font-medium">
        Use your own model
      </h2>
      <p className="mt-2 text-sm text-muted">
        Your key stays in this tab until you close or reload it. It is sent with each request, and
        never saved.
      </p>
      <form onSubmit={(event) => void handleSubmit(event)} className="mt-4 space-y-3">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Provider</span>
          <select
            value={draft.provider}
            onChange={(event) => {
              const next = PROVIDERS.find(({ name }) => name === event.currentTarget.value)
              // A key only works with the provider it came from.
              if (next) setDraft({ provider: next.name, model: next.model, key: '' })
            }}
            className={field}
          >
            {PROVIDERS.map(({ name, label }) => (
              <option key={name} value={name}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Model</span>
          <input
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={draft.model}
            placeholder={draft.provider === 'openrouter' ? 'maker/model' : undefined}
            onChange={(event) => setDraft({ ...draft, model: event.currentTarget.value })}
            className={field}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">API key</span>
          <input
            type="password"
            autoComplete="off"
            value={draft.key}
            onChange={(event) => setDraft({ ...draft, key: event.currentTarget.value })}
            className={field}
          />
        </label>
        {error && (
          <p role="alert" className="text-sm wrap-anywhere text-alert-ink">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          {current && (
            <button
              type="button"
              onClick={() => {
                setOwnModel(null)
                onClose()
              }}
              className="mr-auto h-9 cursor-pointer rounded-full px-3 text-sm font-medium text-muted hover:bg-chrome hover:text-ink"
            >
              Remove key{freeModelName && ' and use the free model'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-9 cursor-pointer rounded-full px-4 text-sm font-medium ring ring-line hover:bg-chrome"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!isComplete || isTesting}
            className="h-9 cursor-pointer rounded-full bg-ink px-4 text-sm font-medium text-sheet hover:bg-ink/85 disabled:cursor-default disabled:opacity-50"
          >
            {isTesting ? 'Testing…' : 'Test and use'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
