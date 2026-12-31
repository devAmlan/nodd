type SelectFieldProps<T extends string> = {
  label: string
  options: { value: T; label: string }[]
  /** Null when the selected layers have different values. */
  value: T | null
  onChange: (value: T) => void
}

export function SelectField<T extends string>(props: SelectFieldProps<T>) {
  const { label, options, value, onChange } = props
  return (
    <select
      aria-label={label}
      title={label}
      value={value ?? ''}
      onChange={(event) => {
        const chosen = options.find((option) => option.value === event.currentTarget.value)
        if (chosen) onChange(chosen.value)
      }}
      className="h-8 min-w-0 flex-1 cursor-pointer rounded-lg bg-chrome/70 px-1.5 text-ui"
    >
      {value === null && (
        <option value="" disabled>
          Mixed
        </option>
      )}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}
