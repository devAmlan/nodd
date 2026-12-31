import { useState } from 'react'

type EditableNameProps = {
  label: string
  value: string
  className?: string
  autoFocus?: boolean
  onChange: (value: string) => void
  onClose?: () => void
}

/** A name that is saved on Enter or when leaving the field. Escape or an empty name keeps the old one. */
export function EditableName(props: EditableNameProps) {
  const { label, value, className = '', autoFocus = false, onChange, onClose } = props
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      type="text"
      aria-label={label}
      autoFocus={autoFocus}
      value={draft ?? value}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={() => {
        const next = draft?.trim()
        setDraft(null)
        if (next && next !== value) onChange(next)
        onClose?.()
      }}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape') setDraft(null)
        if (event.key === 'Escape') onClose?.()
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
      className={`min-w-0 ${className}`}
    />
  )
}
