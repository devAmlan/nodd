import { useNode } from '../canvas/design-source'
import { Icon } from '../ui/icon'
import { useEditor } from './editor-context'
import { iconOf } from './layer-row'
import { reveal } from './viewport'

/** Stands for a layer in the chat, and shows it on the canvas. */
export function LayerChip({ id, name }: { id: string; name: string }) {
  const editor = useEditor()
  const node = useNode(id)
  return (
    <button
      type="button"
      title={node ? `Show “${name}”` : `“${name}” is no longer here`}
      disabled={!node}
      onClick={() => {
        editor.store.select([id])
        reveal(editor, [id])
      }}
      className="inline-flex h-6 max-w-full min-w-0 cursor-pointer items-center gap-1 rounded-full bg-nod-soft pr-2 pl-1.5 align-middle text-xs font-medium text-nod-ink enabled:hover:bg-nod/25 disabled:cursor-default disabled:opacity-60"
    >
      <Icon name={node ? iconOf(node) : 'frame'} className="size-3.5" />
      <span className="truncate">{name}</span>
    </button>
  )
}
