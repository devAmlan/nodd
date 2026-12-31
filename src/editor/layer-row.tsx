import type { DragEvent, KeyboardEvent, ReactNode } from 'react'
import { useChildren } from '../canvas/design-source'
import type { DesignNode } from '../design/design-node'
import { EditableName } from '../ui/editable-name'
import { Icon, type IconName } from '../ui/icon'

export type DropZone = 'above' | 'inside' | 'below'

type LayerRowProps = {
  node: DesignNode
  depth: number
  isOpen: boolean
  isSelected: boolean
  isRenaming: boolean
  dropZone: DropZone | null
  /** Undefined when nothing is selected, and then every row can be tabbed to. */
  isTabStop: boolean | undefined
  children: ReactNode
  onToggle: (isOpen: boolean) => void
  onSelect: (isAdding: boolean) => void
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
  onRenameStart: () => void
  onRename: (name: string) => void
  onRenameEnd: () => void
  onDragStart: (event: DragEvent) => void
  onDragOver: (event: DragEvent, zone: DropZone) => void
}

const DROP_LOOKS = {
  above: 'before:absolute before:inset-x-0 before:-top-px before:h-0.5 before:bg-nod-ink',
  below: 'before:absolute before:inset-x-0 before:-bottom-px before:h-0.5 before:bg-nod-ink',
  inside: 'outline-2 -outline-offset-2 outline-nod-ink',
}

export function LayerRow(props: LayerRowProps) {
  const { node, depth, isOpen, isSelected, isRenaming, dropZone, isTabStop, children } = props
  const childCount = useChildren(node.id).length
  const hasChildren = childCount > 0

  function handleDragOver(event: DragEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const position = (event.clientY - box.top) / box.height
    const edge = node.type === 'frame' ? 0.28 : 0.5
    const zone = position < edge ? 'above' : position >= 1 - edge ? 'below' : 'inside'
    props.onDragOver(event, zone)
  }

  return (
    <>
      <div
        role="treeitem"
        data-layer-id={node.id}
        aria-level={depth + 1}
        aria-selected={isSelected}
        aria-expanded={hasChildren ? isOpen : undefined}
        tabIndex={isTabStop === false ? -1 : 0}
        draggable={!isRenaming}
        onClick={(event) => props.onSelect(event.shiftKey || event.ctrlKey || event.metaKey)}
        onDoubleClick={props.onRenameStart}
        onKeyDown={isRenaming ? undefined : props.onKeyDown}
        onDragStart={props.onDragStart}
        onDragOver={handleDragOver}
        className={`relative flex h-7.5 cursor-default items-center gap-2 rounded-full pr-2 text-ui -outline-offset-2 hover:bg-ink/5 aria-selected:bg-ink/10 ${dropZone ? DROP_LOOKS[dropZone] : ''}`}
        style={{ paddingLeft: 6 + depth * 14 }}
      >
        {hasChildren ? (
          <button
            type="button"
            tabIndex={-1}
            aria-label={isOpen ? `Close ${node.name}` : `Open ${node.name}`}
            onClick={(event) => {
              event.stopPropagation()
              props.onToggle(!isOpen)
            }}
            onDoubleClick={(event) => event.stopPropagation()}
            className="grid size-5 shrink-0 cursor-pointer place-items-center rounded text-muted hover:text-ink"
          >
            <Icon name="chevron" className={`size-3 ${isOpen ? 'rotate-90' : ''}`} />
          </button>
        ) : (
          <span className="w-5 shrink-0" />
        )}
        <Icon name={iconOf(node)} className="size-3.5 text-muted" />
        {isRenaming ? (
          <EditableName
            label="Layer name"
            value={node.name}
            autoFocus
            onChange={props.onRename}
            onClose={props.onRenameEnd}
            className="h-6 flex-1 rounded-md bg-sheet px-1.5"
          />
        ) : (
          <span className="truncate" title={node.name}>
            {node.name}
          </span>
        )}
        {hasChildren && !isOpen && !isRenaming && (
          <span className="ml-auto shrink-0 rounded-full bg-ink/6 px-1.5 text-xs text-muted tabular-nums">
            {childCount}
          </span>
        )}
      </div>
      {children}
    </>
  )
}

export function iconOf(node: DesignNode): IconName {
  if (node.type !== 'frame') return node.type
  return node.layout?.direction ?? 'frame'
}
