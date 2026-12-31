import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { useChildren } from '../canvas/design-source'
import { childrenOf, frameOf, pathTo, type DesignDocument } from '../design/design-document'
import type { DesignNode } from '../design/design-node'
import { useEditor, useEditorState } from './editor-context'
import { IconButton } from '../ui/icon-button'
import { LayerRow, type DropZone } from './layer-row'

type Drop = { id: string; zone: DropZone }

/** The layers as a tree. The one drawn on top is first, except in a layout, which reads in order. */
export function LayerPanel() {
  const { store, actions } = useEditor()
  const selection = useEditorState('selection')
  const [open, setOpen] = useState<ReadonlySet<string>>(
    () => new Set(childrenOf(store.getState().document, null).map(({ id }) => id)),
  )
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [drop, setDrop] = useState<Drop | null>(null)
  const dragged = useRef<readonly string[]>([])
  const tree = useRef<HTMLDivElement>(null)

  // Opens the tree around whatever was selected on the canvas, and brings it into view.
  useEffect(() => {
    const { document } = store.getState()
    const around = selection.flatMap((id) => pathTo(document, id).slice(0, -1).map(({ id }) => id))
    setOpen((current) =>
      around.every((id) => current.has(id)) ? current : new Set([...current, ...around]),
    )
    const frame = requestAnimationFrame(() => {
      const [first] = selection
      if (first) rowOf(first)?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [store, selection])

  function rowOf(id: string): HTMLElement | null {
    return tree.current?.querySelector<HTMLElement>(`[data-layer-id="${CSS.escape(id)}"]`) ?? null
  }

  function toggle(id: string, isOpen: boolean) {
    setOpen((current) => {
      const next = new Set(current)
      if (isOpen) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function handleSelect(id: string, isAdding: boolean) {
    if (!isAdding) store.select([id])
    else if (selection.includes(id)) store.select(selection.filter((other) => other !== id))
    else store.select([...selection, id])
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>, node: DesignNode) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const { document } = store.getState()
    const hasChildren = childrenOf(document, node.id).length > 0
    const rows = [...(tree.current?.querySelectorAll<HTMLElement>('[data-layer-id]') ?? [])]
    const index = rows.findIndex((row) => row.dataset.layerId === node.id)
    const focus = (row: HTMLElement | null | undefined) => row?.focus()
    switch (event.key) {
      case 'ArrowDown':
        focus(rows[index + 1])
        break
      case 'ArrowUp':
        focus(rows[index - 1])
        break
      case 'ArrowRight':
        if (hasChildren && !open.has(node.id)) toggle(node.id, true)
        else if (hasChildren) focus(rows[index + 1])
        break
      case 'ArrowLeft':
        if (hasChildren && open.has(node.id)) toggle(node.id, false)
        else if (node.parentId) focus(rowOf(node.parentId))
        break
      case 'Enter':
      case ' ':
        handleSelect(node.id, event.shiftKey)
        break
      case 'F2':
        setRenamingId(node.id)
        break
      default:
        return
    }
    event.preventDefault()
  }

  function handleDragStart(event: DragEvent, node: DesignNode) {
    if (!selection.includes(node.id)) store.select([node.id])
    dragged.current = selection.includes(node.id) ? selection : [node.id]
    event.dataTransfer.effectAllowed = 'move'
    // Firefox only starts a drag that carries some data.
    event.dataTransfer.setData('text/plain', node.name)
  }

  function handleDragOver(event: DragEvent, node: DesignNode, zone: DropZone) {
    const { document } = store.getState()
    const isInsideDragged = pathTo(document, node.id).some(({ id }) => dragged.current.includes(id))
    if (dragged.current.length === 0 || isInsideDragged) return
    event.preventDefault()
    if (drop?.id !== node.id || drop.zone !== zone) setDrop({ id: node.id, zone })
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault()
    const { document } = store.getState()
    const target = drop && document.nodes.get(drop.id)
    if (target) {
      const { parentId, beforeId } = spotFor(document, target, drop.zone)
      actions.moveTo(dragged.current, parentId, beforeId)
      if (drop.zone === 'inside') toggle(target.id, true)
    }
    handleDragEnd()
  }

  function handleDragEnd() {
    dragged.current = []
    setDrop(null)
  }

  function renderRow(node: DesignNode, depth: number) {
    return (
      <LayerRow
        key={node.id}
        node={node}
        depth={depth}
        isOpen={open.has(node.id)}
        isSelected={selection.includes(node.id)}
        isRenaming={renamingId === node.id}
        dropZone={drop?.id === node.id ? drop.zone : null}
        // Only one row takes part in tabbing, and the arrow keys reach the others.
        isTabStop={selection.length > 0 ? selection[0] === node.id : undefined}
        onToggle={(isOpen) => toggle(node.id, isOpen)}
        onSelect={(isAdding) => handleSelect(node.id, isAdding)}
        onKeyDown={(event) => handleKeyDown(event, node)}
        onRenameStart={() => setRenamingId(node.id)}
        onRename={(name) => actions.rename(node.id, name)}
        onRenameEnd={() => {
          setRenamingId(null)
          requestAnimationFrame(() => rowOf(node.id)?.focus())
        }}
        onDragStart={(event) => handleDragStart(event, node)}
        onDragOver={(event, zone) => handleDragOver(event, node, zone)}
      >
        {node.type === 'frame' && open.has(node.id) && (
          <LayerChildren parentId={node.id} render={(child) => renderRow(child, depth + 1)} />
        )}
      </LayerRow>
    )
  }

  return (
    <>
      <div className="flex h-9 shrink-0 items-center justify-between pr-3 pl-5">
        <h2 className="text-xs text-muted">Layers</h2>
        <IconButton icon="collapse" label="Close all" onClick={() => setOpen(new Set())} />
      </div>
      <div
        ref={tree}
        role="tree"
        aria-label="Layers"
        aria-multiselectable="true"
        onDrop={handleDrop}
        onDragEnd={handleDragEnd}
        className="min-h-0 flex-1 overflow-y-auto px-2 pb-3"
      >
        <LayerChildren parentId={null} render={(node) => renderRow(node, 0)} />
      </div>
    </>
  )
}

type LayerChildrenProps = {
  parentId: string | null
  render: (node: DesignNode) => React.ReactNode
}

function LayerChildren({ parentId, render }: LayerChildrenProps) {
  const { store } = useEditor()
  const children = useChildren(parentId)
  const isInOrder = readsInOrder(store.getState().document, parentId)
  return (isInOrder ? children : children.toReversed()).map(render)
}

function readsInOrder(document: DesignDocument, parentId: string | null): boolean {
  return frameOf(document, parentId)?.layout !== undefined
}

/** Turns a place in the panel into a place in the tree, which is stored back to front. */
function spotFor(document: DesignDocument, target: DesignNode, zone: DropZone) {
  if (zone === 'inside') return { parentId: target.id, beforeId: null }
  const { parentId } = target
  if ((zone === 'above') === readsInOrder(document, parentId)) {
    return { parentId, beforeId: target.id }
  }
  const siblings = childrenOf(document, parentId)
  const next = siblings[siblings.findIndex(({ id }) => id === target.id) + 1]
  return { parentId, beforeId: next?.id ?? null }
}
