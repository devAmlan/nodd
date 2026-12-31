import type { ImportIssue } from '../fig/import-issue'
import { Icon } from '../ui/icon'

type ImportReportProps = { issues: Omit<ImportIssue, 'kind'>[]; onClose: () => void }

export function ImportReport({ issues, onClose }: ImportReportProps) {
  return (
    <aside
      aria-labelledby="report-title"
      className="absolute top-3 right-3 z-10 flex max-h-[calc(100%-1.5rem)] w-80 max-w-[calc(100%-1.5rem)] flex-col rounded-2xl bg-sheet shadow-design transition-[opacity,transform] duration-200 ease-out starting:translate-x-3 starting:opacity-0 motion-reduce:starting:translate-x-0"
    >
      <div className="flex items-center justify-between py-3 pr-3 pl-5">
        <h2 id="report-title" className="font-medium">
          Differences from Figma
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid size-8 cursor-pointer place-items-center rounded-full text-muted transition-[background-color,transform] duration-150 ease-out hover:bg-chrome active:scale-[0.97]"
        >
          <Icon name="close" />
        </button>
      </div>
      <ul className="min-h-0 overflow-y-auto px-5 pb-5">
        {issues.map(({ message, layers }) => (
          <li key={message} className="border-t border-line py-3 first:border-t-0">
            <p className="leading-snug">{message}</p>
            <p className="mt-1 text-sm wrap-anywhere text-muted">{layers.join(', ')}</p>
          </li>
        ))}
      </ul>
    </aside>
  )
}
