import { useState } from 'react'
import { NumberField } from './number-field'

type ColorFieldProps = {
  label: string
  /** As #rrggbb or #rrggbbaa, or null when the selected layers have different colours. */
  value: string | null
  onChange: (value: string) => void
}

export function ColorField({ label, value, onChange }: ColorFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const solid = value?.slice(0, 7) ?? null
  const alpha = value && value.length > 7 ? value.slice(7) : ''
  const opacity = alpha ? (Number.parseInt(alpha, 16) / 255) * 100 : 100

  function applyDraft() {
    if (draft === null) return
    setDraft(null)
    const next = parseColor(draft)
    if (next && next !== solid) onChange(next + alpha)
  }

  return (
    <div role="group" aria-label={label} className="flex min-w-0 flex-1 gap-1.5">
      <div className="flex h-8 min-w-0 flex-[1.6] items-center gap-2 rounded-lg bg-chrome/70 px-1.5 text-ui has-focus:outline-2 has-focus:outline-nod-ink">
        <input
          type="color"
          aria-label={`${label}, picker`}
          value={solid ?? '#ffffff'}
          onChange={(event) => onChange(event.currentTarget.value + alpha)}
          className="color-swatch size-5 shrink-0 cursor-pointer"
        />
        <input
          type="text"
          aria-label={`${label}, hex code`}
          value={draft ?? solid?.slice(1) ?? ''}
          placeholder={value === null ? 'Mixed' : undefined}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onBlur={applyDraft}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') {
              setDraft(null)
              event.currentTarget.blur()
            }
          }}
          className="w-full min-w-0 bg-transparent uppercase outline-none placeholder:normal-case"
        />
      </div>
      <NumberField
        label={`${label}, opacity in percent`}
        prefix="%"
        value={value === null ? null : Math.round(opacity)}
        min={0}
        max={100}
        disabled={solid === null}
        onChange={(percent) => solid && onChange(solid + toAlpha(percent))}
      />
    </div>
  )
}

/** Accepts the short form too, such as f00 for ff0000. */
function parseColor(text: string): string | null {
  const hex = text.trim().replace(/^#/, '').toLowerCase()
  if (/^[0-9a-f]{6}$/.test(hex)) return `#${hex}`
  return /^[0-9a-f]{3}$/.test(hex) ? `#${[...hex].map((digit) => digit + digit).join('')}` : null
}

function toAlpha(percent: number): string {
  if (percent >= 100) return ''
  return Math.round((percent / 100) * 255)
    .toString(16)
    .padStart(2, '0')
}
