type CheckboxProps = {
  label: string
  checked: boolean
  /** Some, but not all, of what this box stands for is chosen. */
  isMixed?: boolean
  onChange: (checked: boolean) => void
}

export function Checkbox({ label, checked, isMixed = false, onChange }: CheckboxProps) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      ref={(input) => {
        // HTML has no attribute for this state.
        if (input) input.indeterminate = isMixed
      }}
      onChange={(event) => onChange(event.currentTarget.checked)}
      className="size-4 shrink-0 cursor-pointer accent-nod-ink"
    />
  )
}
