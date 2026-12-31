import { EditableName } from '../ui/editable-name'
import { useEditor, useEditorState } from './editor-context'
import { BorderSection, RadiusSection, ShadowSection } from './box-sections'
import { FillSection, VectorColorSection } from './fill-section'
import { LayoutSection } from './layout-section'
import { SizeSection } from './size-section'
import { TextSection } from './text-section'
import { isBox, isText, isVector, useSelectionEdit } from './use-selection-edit'

export function PropertiesPanel() {
  const { store, actions } = useEditor()
  const { nodes } = useSelectionEdit()
  const typing = useEditorState('typing')
  const [first, ...others] = nodes
  // A new text is not in the design until it has something in it, so it cannot be changed yet.
  if (!first || typing?.isNew) {
    return (
      <p className="p-5 text-sm text-muted">
        {typing ? 'Type your text, then press Escape.' : 'Select a layer to change how it looks.'}
      </p>
    )
  }
  return (
    // Fields start fresh for each selection, so a half-typed value never moves to another layer.
    // Labels cannot be highlighted, or Backspace would seem to edit them but delete the layer.
    <div key={nodes.map(({ id }) => id).join()} className="select-none">
      <div className="flex px-2 pt-3 text-sm font-medium">
        {others.length > 0 ? (
          <p className="px-2 py-1">{nodes.length} layers</p>
        ) : first.type === 'text' ? (
          // The name of a text is usually its words, so this edits the words.
          <button
            type="button"
            title={`Edit text: ${first.name}`}
            onClick={() => store.setTyping({ id: first.id, isNew: false })}
            className="min-w-0 flex-1 cursor-text truncate rounded-lg px-2 py-1 text-left hover:bg-chrome"
          >
            {first.name}
          </button>
        ) : (
          <EditableName
            label="Layer name"
            value={first.name}
            onChange={(name) => actions.rename(first.id, name)}
            className="flex-1 truncate rounded-lg px-2 py-1 hover:bg-chrome"
          />
        )}
      </div>
      <SizeSection />
      {first.type === 'frame' && others.length === 0 && <LayoutSection frame={first} />}
      {nodes.every(isText) && <TextSection />}
      {nodes.every(isVector) && <VectorColorSection />}
      {nodes.every(isBox) && (
        <>
          <FillSection />
          <BorderSection />
          {nodes.every(({ type }) => type !== 'ellipse') && <RadiusSection />}
        </>
      )}
      <ShadowSection />
    </div>
  )
}
