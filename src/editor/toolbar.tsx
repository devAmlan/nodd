import type { IconName } from '../ui/icon'
import { IconButton } from '../ui/icon-button'
import { Segmented } from '../ui/segmented'
import { useEditor, useEditorState } from './editor-context'
import type { ReviewView, Tool } from './editor-store'

const LOOKING: ToolButton[] = [
  { tool: 'select', icon: 'select', label: 'Select', shortcut: 'V' },
  { tool: 'hand', icon: 'hand', label: 'Move around', shortcut: 'H or hold Space' },
]
const DRAWING: ToolButton[] = [
  { tool: 'frame', icon: 'frame', label: 'Frame', shortcut: 'F' },
  { tool: 'rect', icon: 'rect', label: 'Rectangle', shortcut: 'R' },
  { tool: 'ellipse', icon: 'ellipse', label: 'Ellipse', shortcut: 'O' },
  { tool: 'text', icon: 'text', label: 'Text', shortcut: 'T' },
]
type ToolButton = { tool: Tool; icon: IconName; label: string; shortcut: string }

export function Toolbar() {
  const { store } = useEditor()
  const current = useEditorState('tool')
  const review = useEditorState('review')
  const isAiWorking = useEditorState('aiDraft') !== null
  const isPending = [...(review?.statuses.values() ?? [])].includes('pending')
  const isLooking = isAiWorking || review?.view === 'after'
  const tools = isLooking ? LOOKING : [...LOOKING, ...DRAWING]

  return (
    <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl bg-sheet p-1.5 shadow-design ring ring-ink/5">
      <div role="group" aria-label="Tools" className="flex gap-0.5">
        {tools.map(({ tool, icon, label, shortcut }) => (
          <IconButton
            key={tool}
            look="tile"
            icon={icon}
            label={label}
            shortcut={shortcut}
            isPressed={tool === current}
            onClick={() => store.setTool(tool)}
          />
        ))}
      </div>
      {review && isPending && (
        <>
          <span className="h-5 w-px bg-line" />
          <Segmented<ReviewView>
            label="Show the design"
            options={[
              { value: 'before', label: 'Before' },
              { value: 'after', label: 'After' },
            ]}
            value={review.view}
            onChange={store.setReviewView}
          />
        </>
      )}
    </div>
  )
}
