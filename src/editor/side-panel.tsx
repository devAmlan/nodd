import { Segmented } from '../ui/segmented'
import { ChatPanel } from './chat-panel'
import { useEditor, useEditorState } from './editor-context'
import type { SidePanel as Panel } from './editor-store'
import { PropertiesPanel } from './properties-panel'

/** The right side of the editor: asking AI, or changing things by hand. */
export function SidePanel() {
  const { store } = useEditor()
  const panel = useEditorState('sidePanel')
  const review = useEditorState('review')
  const isAiWorking = useEditorState('aiDraft') !== null
  const waiting = [...(review?.statuses.values() ?? [])].filter((status) => status === 'pending')

  return (
    <aside
      aria-label="Chat and design"
      className="flex w-72 shrink-0 flex-col border-l border-line bg-sheet lg:w-84"
    >
      <div className="flex h-12 shrink-0 items-center border-b border-line px-3">
        <Segmented<Panel>
          label="Show"
          options={[
            {
              value: 'chat',
              label: (
                <>
                  Chat
                  {waiting.length > 0 && (
                    <span className="rounded-full bg-nod-ink px-1.5 text-xs text-sheet">
                      {waiting.length}
                      <span className="sr-only"> to review</span>
                    </span>
                  )}
                </>
              ),
            },
            { value: 'design', label: 'Design' },
          ]}
          value={panel}
          onChange={store.setSidePanel}
        />
      </div>
      {/* Kept on the page while hidden, because leaving it would stop the AI. */}
      <ChatPanel isHidden={panel !== 'chat'} />
      {panel === 'design' && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {isAiWorking || review?.view === 'after' ? (
            <p className="p-4 text-ui text-muted">
              {isAiWorking
                ? 'You can edit again when the AI is done.'
                : 'These are suggestions. Switch to Before to edit your design.'}
            </p>
          ) : (
            <PropertiesPanel />
          )}
        </div>
      )}
    </aside>
  )
}
