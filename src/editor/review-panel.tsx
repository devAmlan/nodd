import { useRef, useState } from 'react'
import { layersOf, withDependents, withNeeded, type Change } from '../design/proposal'
import { Button } from '../ui/button'
import { IconButton } from '../ui/icon-button'
import { useEditor } from './editor-context'
import type { Review } from './editor-store'
import { reveal } from './viewport'

/** The suggested changes, each waiting to be accepted or rejected. */
export function ReviewPanel({ review }: { review: Review }) {
  const { store } = useEditor()
  const { proposal, statuses } = review
  /** Says what else a decision took with it, since that is easy to miss in the list. */
  const [notice, setNotice] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const pending = proposal.changes.filter(({ id }) => statuses.get(id) === 'pending')
  const pendingIds = pending.map(({ id }) => id)

  function othersIn(changes: Change[], change: Change): Change[] {
    return changes.filter(({ id }) => id !== change.id && pendingIds.includes(id))
  }

  /** The button just pressed is about to go, which would send keyboard users back to the start. */
  function finish(message: string) {
    setNotice(message)
    heading.current?.focus()
  }

  function handleAccept(change: Change) {
    const others = othersIn(withNeeded(proposal, [change.id]), change)
    store.accept([change.id])
    finish(others.length > 0 ? `Also accepted ${listOf(others)}, which it builds on.` : '')
  }

  function handleReject(change: Change) {
    const others = othersIn(withDependents(proposal, [change.id]), change)
    store.reject([change.id])
    finish(others.length > 0 ? `Also rejected ${listOf(others)}, which built on it.` : '')
  }

  return (
    <section
      aria-labelledby="review-heading"
      className="overflow-hidden rounded-2xl border border-line text-sm"
    >
      <h2
        ref={heading}
        id="review-heading"
        tabIndex={-1}
        className="px-4 pt-3 pb-2 font-medium outline-none"
      >
        {pending.length === 0
          ? 'Review finished'
          : pending.length === 1
            ? '1 suggestion'
            : `${pending.length} suggestions`}
      </h2>
      <ul className="px-2">
        {proposal.changes.map((change) => (
          <ChangeRow
            key={change.id}
            change={change}
            review={review}
            onAccept={() => handleAccept(change)}
            onReject={() => handleReject(change)}
          />
        ))}
      </ul>
      <p role="status" className="px-4 pt-1 text-ui wrap-anywhere text-muted empty:hidden">
        {notice}
      </p>
      {pending.length > 0 ? (
        <div className="mt-2 flex items-center justify-end gap-1 bg-canvas p-2">
          <button
            type="button"
            onClick={() => {
              store.reject(pendingIds)
              finish('')
            }}
            className="h-9 cursor-pointer rounded-full px-3 text-sm font-medium text-muted hover:bg-ink/6 hover:text-ink"
          >
            Reject all
          </button>
          <Button
            onClick={() => {
              store.accept(pendingIds)
              finish('')
            }}
          >
            Accept all
          </Button>
        </div>
      ) : (
        <div className="h-3" />
      )}
    </section>
  )
}

type ChangeRowProps = {
  change: Change
  review: Review
  onAccept: () => void
  onReject: () => void
}

function ChangeRow({ change, review, onAccept, onReject }: ChangeRowProps) {
  const editor = useEditor()
  const { proposal, statuses } = review
  const status = statuses.get(change.id) ?? 'outdated'
  const needed = proposal.changes.filter(
    ({ id }) => change.dependsOn.includes(id) && statuses.get(id) === 'pending',
  )

  function showLayers() {
    const { document } = editor.store.getState()
    const ids = layersOf(change).filter((id) => document.nodes.has(id))
    editor.store.select(ids)
    reveal(editor, ids)
  }

  return (
    <li className="flex items-start gap-0.5">
      <button
        type="button"
        title="Show on the canvas"
        onClick={showLayers}
        className="min-w-0 flex-1 cursor-pointer rounded-lg px-2 py-1.5 text-left -outline-offset-2 hover:bg-ink/5"
      >
        <span className={`block wrap-anywhere ${status === 'pending' ? '' : 'text-muted'}`}>
          {change.label}
        </span>
        {status === 'pending' && needed.length > 0 && (
          <span className="block text-ui wrap-anywhere text-muted">Builds on {listOf(needed)}</span>
        )}
        {status === 'accepted' && <span className="block text-ui text-nod-ink">Accepted</span>}
        {status === 'rejected' && <span className="block text-ui text-muted">Rejected</span>}
        {status === 'outdated' && (
          <span className="block text-ui text-alert-ink">
            Out of date, because the design has changed
          </span>
        )}
      </button>
      {status === 'pending' && (
        <>
          <IconButton icon="close" label={`Reject “${change.label}”`} onClick={onReject} />
          <IconButton icon="check" label={`Accept “${change.label}”`} onClick={onAccept} />
        </>
      )}
    </li>
  )
}

function listOf(changes: Change[]): string {
  return new Intl.ListFormat('en').format(changes.map(({ label }) => `“${label}”`))
}
