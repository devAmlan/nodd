import { useLayoutEffect, useRef, type ReactNode } from 'react'

type DialogProps = {
  role?: 'dialog' | 'alertdialog'
  labelledBy: string
  describedBy?: string
  children: ReactNode
  /** Called for Escape. Leave the dialog out of the page to close it. */
  onCancel: () => void
}

/** A window over the page, which keeps the keyboard inside. Open for as long as it is on the page. */
export function Dialog({ role = 'dialog', labelledBy, describedBy, children, onCancel }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    // Closing it before it leaves the page gives focus back to the button that opened it.
    return () => element?.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      role={role}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
      className="m-auto w-[calc(100%-2.5rem)] max-w-sm rounded-3xl bg-sheet p-6 text-ink ring ring-line backdrop:bg-ink/40"
    >
      {children}
    </dialog>
  )
}
