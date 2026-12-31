import { useMemo } from 'react'
import { useChildren } from '../canvas/design-source'
import { NodeView } from '../canvas/node-view'
import { TextTypingContext } from '../canvas/text-content'
import { update } from '../design/operations'
import { replaceText } from './edit-text'
import { useEditor, useEditorState } from './editor-context'
import { SelectionOverlay } from './selection-overlay'
import { useCanvasGestures } from './use-canvas-gestures'

export function Canvas() {
  const { store, geometry } = useEditor()
  const viewport = useEditorState('viewport')
  const tool = useEditorState('tool')
  const typing = useEditorState('typing')
  const roots = useChildren(null)
  const { guide, hoveredId, isPanning, handlers } = useCanvasGestures()

  const textTyping = useMemo(
    () => typing && { id: typing.id, onFinish: (text: string | null) => finishTyping(text) },
    [typing],
  )

  function finishTyping(text: string | null) {
    const { document, typing } = store.getState()
    if (!typing) return
    store.setTyping(null)
    const node = document.nodes.get(typing.id)
    if (node?.type !== 'text') return
    if (typing.isNew) {
      if (!text) {
        store.cancelPreview()
        return
      }
      const name = text.trim().split('\n')[0]?.slice(0, 40) || node.name
      const created = { ...node, name, runs: replaceText(node.runs, text) }
      store.commit([{ op: 'create', node: created }], { select: [node.id] })
    } else if (text === '') {
      // Text with nothing in it cannot be seen or clicked, so it goes.
      store.commit([{ op: 'delete', nodes: [node] }], { select: [] })
    } else if (text !== null) {
      store.commit(update(node, { runs: replaceText(node.runs, text) }))
    }
  }

  const cursor = isPanning ? 'grabbing' : tool === 'hand' ? 'grab' : tool === 'select' ? 'default' : 'crosshair'
  return (
    <div
      ref={geometry.canvas}
      tabIndex={0}
      role="application"
      aria-label="Canvas"
      className="relative h-full touch-none overflow-hidden bg-canvas -outline-offset-2 select-none"
      style={{ cursor }}
      {...handlers}
    >
      <div
        data-world
        className="absolute top-0 left-0 origin-top-left"
        style={{
          transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})`,
        }}
      >
        <TextTypingContext value={textTyping}>
          {roots.map(({ id }) => (
            <NodeView key={id} id={id} />
          ))}
        </TextTypingContext>
      </div>
      <SelectionOverlay guide={guide} hoveredId={hoveredId} />
    </div>
  )
}
