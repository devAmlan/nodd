import { Link } from '@tanstack/react-router'
import type { DesignSummary } from './storage/design-storage'
import { FileButton } from './ui/file-button'
import { Icon } from './ui/icon'
import { NoddCharacter } from './ui/nodd-character'

type StartViewProps = {
  /** The file being read, if any. */
  readingName: string | null
  error: string | null
  isDragging: boolean
  designs: DesignSummary[]
  isOpening: boolean
  onPick: (file: File) => void
  onStartBlank: () => void
}

export function StartView(props: StartViewProps) {
  const { readingName, error, isDragging, designs, isOpening, onPick, onStartBlank } = props
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-5 py-12">
      <NoddCharacter isBusy={readingName !== null} />
      <h1 className="mt-6 text-center text-[2.125rem] leading-tight font-medium tracking-[-0.025em] text-balance sm:text-[2.5rem]">
        Bring in your Figma file
      </h1>

      <div
        className={`mt-9 w-full max-w-2xl rounded-sheet bg-canvas ring transition-shadow duration-150 ease-out ${isDragging ? 'ring-2 ring-nod' : 'ring-line'}`}
      >
        <div className="rounded-sheet bg-sheet p-5 shadow-[0_1px_0_var(--color-line)] sm:p-6">
          <p role="status" className="min-h-14 text-lg wrap-anywhere text-muted">
            {readingName ? `Reading ${readingName}…` : isDragging ? 'Let go to open it' : 'Drop a .fig file here'}
          </p>
          <div className="flex items-center justify-between gap-4">
            <span id="file-limit" className="text-sm text-muted">
              Up to 30 MB
            </span>
            <FileButton
              label="Choose file"
              look="primary"
              describedBy="file-limit"
              onPick={onPick}
            />
          </div>
        </div>
        <p className="flex items-center gap-2 px-5 py-3 text-sm text-muted sm:px-6">
          <Icon name="lock" />
          Your file is read in this browser and is not uploaded.
        </p>
      </div>

      <div role="alert" className="w-full max-w-2xl">
        {error && (
          <p className="mt-4 rounded-2xl bg-alert-soft px-5 py-3 wrap-anywhere text-alert-ink">
            {error}
          </p>
        )}
      </div>

      <p className="mt-8 flex w-full max-w-2xl items-start gap-3 px-5 leading-7 sm:px-6">
        <Icon name="help" className="mt-1.5 size-4 text-nod-ink" />
        <span>
          To get a .fig file from Figma, open the <MenuName>File</MenuName> menu and choose{' '}
          <MenuName>Save local copy</MenuName>
        </span>
      </p>

      <div className="mt-8 w-full max-w-2xl border-t border-line px-5 pt-5 sm:px-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-medium">{designs.length > 0 ? 'Your designs' : 'No Figma file?'}</h2>
          <button
            type="button"
            disabled={isOpening}
            onClick={onStartBlank}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 text-sm font-medium ring ring-line hover:bg-chrome disabled:cursor-default disabled:opacity-50"
          >
            <Icon name="plus" />
            Blank design
          </button>
        </div>
        {designs.length > 0 && (
          <ul className="mt-3">
            {designs.map(({ id, name, updatedAt }) => (
              <li key={id}>
                <Link
                  to="/design/$designId"
                  params={{ designId: id }}
                  className="-mx-3 flex h-10 items-center justify-between gap-4 rounded-xl px-3 hover:bg-chrome"
                >
                  <span className="truncate" title={name}>
                    {name}
                  </span>
                  <time
                    dateTime={new Date(updatedAt).toISOString()}
                    className="shrink-0 text-sm text-muted tabular-nums"
                  >
                    {DATE_FORMAT.format(updatedAt)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function MenuName({ children }: { children: string }) {
  return (
    <span className="rounded-md bg-nod-soft px-1.5 py-0.5 font-medium whitespace-nowrap text-nod-ink">
      {children}
    </span>
  )
}
