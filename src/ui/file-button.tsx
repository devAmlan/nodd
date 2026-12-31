import type { ChangeEvent } from 'react'
import { Icon } from './icon'

type FileButtonProps = {
  label: string
  look: 'primary' | 'quiet'
  describedBy?: string
  onPick: (file: File) => void
}

const LOOKS = {
  primary: 'h-10 bg-ink px-4 text-sheet hover:bg-ink/85',
  quiet: 'h-8 px-3 text-sm text-muted hover:bg-sheet hover:text-ink',
}

export function FileButton({ label, look, describedBy, onPick }: FileButtonProps) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    // Cleared so that picking the same file again still fires a change event.
    input.value = ''
    if (file) onPick(file)
  }

  return (
    <label
      className={`relative inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full font-medium transition-[background-color,color,transform] duration-150 ease-out focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-nod-ink active:scale-[0.97] motion-reduce:active:scale-100 ${LOOKS[look]}`}
    >
      {/* Hidden visually, but still reachable by keyboard and screen readers. */}
      <input
        type="file"
        accept=".fig"
        aria-describedby={describedBy}
        onChange={handleChange}
        className="pointer-events-none absolute inset-0 opacity-0"
      />
      {look === 'primary' && <Icon name="upload" />}
      {label}
    </label>
  )
}
