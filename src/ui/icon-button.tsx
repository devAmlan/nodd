import { Icon, type IconName } from './icon'

type IconButtonProps = {
  icon: IconName
  label: string
  /** Shown after the label when hovering, such as "Ctrl Z". */
  shortcut?: string
  /** Leave out for a button that does not stay on. */
  isPressed?: boolean
  disabled?: boolean
  onClick: () => void
}

export function IconButton(props: IconButtonProps) {
  const { icon, label, shortcut, isPressed, disabled = false, onClick } = props
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isPressed}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-muted transition-colors duration-100 hover:bg-chrome hover:text-ink disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent aria-pressed:bg-ink aria-pressed:text-sheet"
    >
      <Icon name={icon} />
    </button>
  )
}
