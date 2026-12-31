import type { ReactNode } from 'react'

type ButtonProps = { children: ReactNode; disabled?: boolean; onClick: () => void }

/** The main action of a screen. */
export function Button({ children, disabled = false, onClick }: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-ink px-4 text-sm font-medium text-sheet transition-[background-color,transform] duration-150 ease-out hover:bg-ink/85 active:scale-[0.97] disabled:cursor-default disabled:opacity-50 motion-reduce:active:scale-100"
    >
      {children}
    </button>
  )
}
