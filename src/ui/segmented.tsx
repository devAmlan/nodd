import { useId, type ReactNode } from 'react'

type SegmentedProps<T extends string> = {
  label: string
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (value: T) => void
}

/** A row of pills where one is always chosen. */
export function Segmented<T extends string>(props: SegmentedProps<T>) {
  const { label, options, value, onChange } = props
  const name = useId()
  return (
    <fieldset className="flex shrink-0 rounded-full bg-chrome p-0.5">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className="relative flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-ui font-medium text-muted tabular-nums transition-colors duration-150 hover:text-ink has-checked:bg-sheet has-checked:text-ink has-checked:shadow-pill has-focus-visible:outline-2 has-focus-visible:outline-nod-ink"
        >
          <input
            type="radio"
            name={name}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  )
}
