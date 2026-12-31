import { Link } from '@tanstack/react-router'
import logoUrl from '../../assets/logo-light.svg'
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
    <header className="flex h-16 shrink-0 items-center gap-4 px-5">
      <Link to="/" className="rounded-lg" aria-label="Nodd, all designs">
        <img src={logoUrl} alt="" className="h-7" />
      </Link>
      <div className="mx-auto flex min-w-0 items-center gap-2">
        <EditableName
          label="Design name"
          value={name}
          onChange={onRename}
          className="field-sizing-content h-8 max-w-80 rounded-full px-3 text-sm font-medium hover:bg-chrome-deep/60"
        />
        <span role="status" className="w-24 text-sm text-muted">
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
      <div className="flex items-center gap-1">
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
        <span className="w-2" />
        <IconButton icon="minus" label="Zoom out" shortcut="Ctrl -" onClick={() => zoomBy(editor, 0.8)} />
        <button
          type="button"
          title="Show the whole design (Shift 1)"
          aria-label={`Zoom is ${Math.round(scale * 100)}%. Show the whole design`}
          onClick={() => zoomToFit(editor)}
          className="h-8 w-14 cursor-pointer rounded-full text-sm font-medium text-muted tabular-nums hover:bg-chrome-deep/60 hover:text-ink"
        >
          {Math.round(scale * 100)}%
        </button>
        <IconButton icon="plus" label="Zoom in" shortcut="Ctrl +" onClick={() => zoomBy(editor, 1.25)} />
      </div>
    </header>
  )
}
