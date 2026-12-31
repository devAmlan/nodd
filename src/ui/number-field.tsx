import { useState, type KeyboardEvent } from 'react'

type NumberFieldProps = {
  label: string
  /** A short name shown inside the field, such as "W". */
  prefix: string
  /** Null when the selected layers have different values. */
  value: number | null
  min?: number
  max?: number
  disabled?: boolean
  /** Steps are quick repeats, such as holding an arrow key. */
  onChange: (value: number, isStep: boolean) => void
}

export function NumberField(props: NumberFieldProps) {
  const { label, prefix, value, min = -100_000, max = 100_000, disabled = false, onChange } = props
  // Only set while typing, so an unfinished number is never applied.
  const [draft, setDraft] = useState<string | null>(null)
  const shown = value === null ? '' : String(Math.round(value * 100) / 100)

  function apply(next: number, isStep: boolean) {
    const allowed = Math.min(max, Math.max(min, Math.round(next * 100) / 100))
    if (allowed !== value) onChange(allowed, isStep)
  }

  function applyDraft() {
    if (draft === null) return
    setDraft(null)
    const typed = Number(draft)
    if (draft.trim() !== '' && draft !== shown && Number.isFinite(typed)) apply(typed, false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // Leaving the field applies it, and gives shortcuts such as undo back to the editor.
    if (event.key === 'Enter') event.currentTarget.blur()
    if (event.key === 'Escape') {
      setDraft(null)
      event.currentTarget.blur()
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const typed = draft === null || draft.trim() === '' ? Number.NaN : Number(draft)
    const from = Number.isFinite(typed) ? typed : (value ?? 0)
    setDraft(null)
    apply(from + (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1), true)
  }

  return (
    <label className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-lg bg-chrome/70 px-2 text-ui has-disabled:opacity-50 has-focus:outline-2 has-focus:outline-nod-ink">
      <span aria-hidden="true" className="shrink-0 text-xs text-muted">
        {prefix}
      </span>
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        title={label}
        disabled={disabled}
        value={draft ?? shown}
        placeholder={value === null ? 'Mixed' : undefined}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={applyDraft}
        onKeyDown={handleKeyDown}
        className="w-full min-w-0 bg-transparent tabular-nums outline-none"
      />
    </label>
  )
}
