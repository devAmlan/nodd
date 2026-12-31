import { Icon } from '../ui/icon'
import { LayerChip } from './layer-chip'
import type { Activity, ChatTurn as Turn } from './use-ai-chat'

export function ChatTurn({ turn }: { turn: Turn }) {
  return (
    <li className="space-y-3 text-sm wrap-anywhere">
      <div className="ml-auto w-fit max-w-[88%] space-y-1.5 rounded-2xl rounded-br-md bg-nod-soft/70 px-3.5 py-2.5">
        {turn.about.length > 0 && (
          <div className="flex flex-wrap gap-1 [&>button]:bg-sheet">
            {turn.about.map(({ id, name }) => (
              <LayerChip key={id} id={id} name={name} />
            ))}
          </div>
        )}
        <p className="whitespace-pre-wrap">{turn.prompt}</p>
      </div>
      {turn.activities.length > 0 && <Activities activities={turn.activities} />}
      {turn.status === 'working' ? (
        <p className="animate-pulse text-ui text-muted motion-reduce:animate-none">{turn.progress}…</p>
      ) : (
        <>
          {turn.reply && <p className="leading-6 whitespace-pre-wrap">{turn.reply}</p>}
          {turn.stopped && (
            <p className="text-alert-ink">
              {turn.stopped}
              {turn.changeCount > 0 && ' You can still review what it did.'}
            </p>
          )}
          {turn.cost && (
            <p className="text-xs text-muted tabular-nums">
              {turn.cost.modelName}, {turn.cost.tokens.toLocaleString()} tokens
            </p>
          )}
        </>
      )}
    </li>
  )
}

/** What the AI did, on one line that opens into every step. */
function Activities({ activities }: { activities: readonly Activity[] }) {
  const worked = activities.filter(({ isRefused }) => !isRefused)
  const edits = worked.filter(({ isEdit }) => isEdit)
  // What it changed says more than what it read on the way.
  const shown = edits.length > 0 ? edits : worked.length > 0 ? worked : activities
  const kinds = [...new Set(shown.map(({ summary }) => summary))]
  return (
    <details className="group text-ui text-muted">
      <summary className="flex w-fit max-w-full cursor-pointer list-none items-center gap-1.5 rounded-md hover:text-ink [&::-webkit-details-marker]:hidden">
        <span className="truncate">{kinds.join(' · ')}</span>
        <Icon name="chevron" className="size-3 transition-transform duration-150 ease-out group-open:rotate-90 motion-reduce:transition-none" />
      </summary>
      <ol className="mt-2 space-y-1 border-l border-line pl-3">
        {activities.map(({ detail, isRefused }, index) => (
          <li key={index}>
            {detail}
            {isRefused && ' (did not work)'}
          </li>
        ))}
      </ol>
    </details>
  )
}
