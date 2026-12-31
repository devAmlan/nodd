import { Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { deleteDesign, type DesignSummary } from './storage/design-storage'
import { ConfirmDialog } from './ui/confirm-dialog'
import { IconButton } from './ui/icon-button'

/** The designs saved in this browser. */
export function DesignList({ designs }: { designs: DesignSummary[] }) {
  const router = useRouter()
  const [doomed, setDoomed] = useState<DesignSummary | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function close() {
    setDoomed(null)
    setError(null)
  }

  async function handleDelete({ id }: DesignSummary) {
    setIsDeleting(true)
    setError(null)
    try {
      await deleteDesign(id)
      await router.invalidate()
      close()
    } catch {
      setError('The design could not be deleted. Try again.')
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <>
      <ul className="mt-3">
        {designs.map((design) => (
          <li key={design.id} className="-mx-3 flex items-center gap-1 rounded-xl pr-1 hover:bg-chrome">
            <Link
              to="/design/$designId"
              params={{ designId: design.id }}
              className="flex h-10 min-w-0 flex-1 items-center justify-between gap-4 rounded-xl px-3"
            >
              <span className="truncate" title={design.name}>
                {design.name}
              </span>
              <time
                dateTime={new Date(design.updatedAt).toISOString()}
                className="shrink-0 text-sm text-muted tabular-nums"
              >
                {DATE_FORMAT.format(design.updatedAt)}
              </time>
            </Link>
            <IconButton
              icon="trash"
              label={`Delete “${design.name}”`}
              onClick={() => setDoomed(design)}
            />
          </li>
        ))}
      </ul>
      {doomed && (
        <ConfirmDialog
          title="Delete this design?"
          confirmLabel={isDeleting ? 'Deleting…' : 'Delete design'}
          isBusy={isDeleting}
          error={error}
          onConfirm={() => void handleDelete(doomed)}
          onCancel={close}
        >
          “{doomed.name}”, last changed {DATE_FORMAT.format(doomed.updatedAt)}, will be deleted from
          this browser. This cannot be undone.
        </ConfirmDialog>
      )}
    </>
  )
}

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
