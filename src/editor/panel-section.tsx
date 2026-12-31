import type { ReactNode } from 'react'
import { IconButton } from '../ui/icon-button'

type PanelSectionProps = {
  title: string
  action?: { icon: 'plus' | 'minus'; label: string; onClick: () => void }
  children?: ReactNode
}

export function PanelSection({ title, action, children }: PanelSectionProps) {
  return (
    <section aria-label={title} className="border-b border-line px-4 py-3 last:border-b-0">
      <div className="flex h-8 items-center justify-between">
        <h2 className="text-ui font-medium">{title}</h2>
        {action && <IconButton {...action} />}
      </div>
      <div className="flex flex-col gap-1.5 empty:hidden">{children}</div>
    </section>
  )
}

export function PanelRow({ children }: { children: ReactNode }) {
  return <div className="flex items-center gap-1.5">{children}</div>
}
