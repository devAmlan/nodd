import { Icon, type IconName } from './icon'

type IconButtonProps = {
  icon: IconName
  label: string
  /** Shown after the label when hovering, such as "Ctrl Z". */
  shortcut?: string
  /** Leave out for a button that does not stay on. */
  isPressed?: boolean
  disabled?: boolean
  /** A tile stays light when it is on, for a row of tools where one always is. */
  look?: 'round' | 'tile'
  onClick: () => void
}

const LOOKS = {
  round: 'size-8 rounded-full text-muted aria-pressed:bg-ink aria-pressed:text-sheet',
  tile: 'size-9 rounded-[0.625rem] text-ink/75 aria-pressed:bg-ink/10 aria-pressed:text-ink',
}

export function IconButton(props: IconButtonProps) {
  const { icon, label, shortcut, isPressed, disabled = false, look = 'round', onClick } = props
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isPressed}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      onClick={onClick}
      className={`grid shrink-0 cursor-pointer place-items-center transition-colors duration-100 hover:bg-ink/6 hover:text-ink disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent ${LOOKS[look]}`}
    >
      <Icon name={icon} />
    </button>
  )
}
