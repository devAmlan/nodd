import type { IconName } from '../ui/icon'
import { IconButton } from '../ui/icon-button'
import { useEditor, useEditorState } from './editor-context'
import type { Tool } from './editor-store'

const TOOLS: { tool: Tool; icon: IconName; label: string; shortcut: string }[] = [
  { tool: 'select', icon: 'select', label: 'Select', shortcut: 'V' },
  { tool: 'hand', icon: 'hand', label: 'Move around', shortcut: 'H or hold Space' },
  { tool: 'frame', icon: 'frame', label: 'Frame', shortcut: 'F' },
  { tool: 'rect', icon: 'rect', label: 'Rectangle', shortcut: 'R' },
  { tool: 'ellipse', icon: 'ellipse', label: 'Ellipse', shortcut: 'O' },
  { tool: 'text', icon: 'text', label: 'Text', shortcut: 'T' },
]

export function Toolbar() {
  const { store } = useEditor()
  const current = useEditorState('tool')
  return (
    <div
      role="group"
      aria-label="Tools"
      className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 gap-1 rounded-full bg-sheet p-1.5 shadow-design"
    >
      {TOOLS.map(({ tool, icon, label, shortcut }) => (
        <IconButton
          key={tool}
          icon={icon}
          label={label}
          shortcut={shortcut}
          isPressed={tool === current}
          onClick={() => store.setTool(tool)}
        />
      ))}
    </div>
  )
}
