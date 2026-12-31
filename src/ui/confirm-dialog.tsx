import { useId, type ReactNode } from 'react'
import { Dialog } from './dialog'

type ConfirmDialogProps = {
  title: string
  children: ReactNode
  /** Says what will happen, such as "Delete design". */
  confirmLabel: string
  isBusy: boolean
  error: string | null
  onConfirm: () => void
  onCancel: () => void
}

/** Asks before something that cannot be undone. Shown for as long as it is on the page. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { title, children, confirmLabel, isBusy, error, onConfirm, onCancel } = props
  const id = useId()
  return (
    <Dialog
      role="alertdialog"
      labelledBy={`${id}-title`}
      describedBy={`${id}-text`}
      onCancel={() => {
        if (!isBusy) onCancel()
      }}
    >
      <h2 id={`${id}-title`} className="text-lg font-medium text-balance">
        {title}
      </h2>
      <div id={`${id}-text`} className="mt-2 text-sm wrap-anywhere text-muted">
        {children}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-alert-ink">
          {error}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        {/* First, so that pressing Enter by habit does no harm. */}
        <button
          type="button"
          disabled={isBusy}
          onClick={onCancel}
          className="h-9 cursor-pointer rounded-full px-4 text-sm font-medium ring ring-line hover:bg-chrome disabled:cursor-default disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={onConfirm}
          className="h-9 cursor-pointer rounded-full bg-alert-ink px-4 text-sm font-medium text-sheet hover:bg-alert-ink/85 disabled:cursor-default disabled:opacity-50"
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}
