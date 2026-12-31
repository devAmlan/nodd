import { EditableName } from '../ui/editable-name'
import { IconButton } from '../ui/icon-button'
import { useEditor, useEditorState } from './editor-context'
import type { SaveStatus } from './use-autosave'
import { zoomBy, zoomToFit } from './viewport'

type EditorHeaderProps = {
  name: string
  status: SaveStatus
  onRename: (name: string) => void
  onRetry: () => void
}

export function EditorHeader({ name, status, onRename, onRetry }: EditorHeaderProps) {
  const editor = useEditor()
  const canUndo = useEditorState('canUndo')
  const canRedo = useEditorState('canRedo')
  const { scale } = useEditorState('viewport')
  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line px-3">
      <div className="flex min-w-0 items-center gap-1.5">
        <EditableName
          label="Design name"
          value={name}
          onChange={onRename}
          className="field-sizing-content h-8 max-w-80 truncate rounded-full px-2.5 text-sm font-medium hover:bg-ink/5"
        />
        <span role="status" className="hidden shrink-0 lg:inline text-ui text-muted">
          {status === 'saved' && 'Saved'}
          {status === 'saving' && 'Saving…'}
        </span>
        {status === 'failed' && (
          <button
            type="button"
            onClick={onRetry}
            className="h-8 cursor-pointer rounded-full bg-alert-soft px-3 text-sm font-medium whitespace-nowrap text-alert-ink"
          >
            Not saved. Try again
          </button>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <IconButton
          icon="undo"
          label="Undo"
          shortcut="Ctrl Z"
          disabled={!canUndo}
          onClick={editor.store.undo}
        />
        <IconButton
          icon="redo"
          label="Redo"
          shortcut="Ctrl Shift Z"
          disabled={!canRedo}
          onClick={editor.store.redo}
        />
        <span className="mx-1.5 h-4 w-px bg-line" />
        <span className="hidden lg:block">
          <IconButton icon="minus" label="Zoom out" shortcut="Ctrl -" onClick={() => zoomBy(editor, 0.8)} />
        </span>
        <button
          type="button"
          title="Show the whole design (Shift 1)"
          aria-label={`Zoom is ${Math.round(scale * 100)}%. Show the whole design`}
          onClick={() => zoomToFit(editor)}
          className="h-8 w-13 cursor-pointer rounded-full text-ui text-muted tabular-nums hover:bg-ink/5 hover:text-ink"
        >
          {Math.round(scale * 100)}%
        </button>
        <span className="hidden lg:block">
          <IconButton icon="plus" label="Zoom in" shortcut="Ctrl +" onClick={() => zoomBy(editor, 1.25)} />
        </span>
      </div>
    </header>
  )
}
