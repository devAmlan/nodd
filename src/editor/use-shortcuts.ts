import { useEffect } from 'react'
import { useEditor } from './editor-context'
import type { Tool } from './editor-store'
import { zoomBy, zoomTo, zoomToFit } from './viewport'

const TOOL_KEYS: Record<string, Tool> = {
  v: 'select',
  h: 'hand',
  f: 'frame',
  r: 'rect',
  o: 'ellipse',
  t: 'text',
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/** Shortcuts for the whole editor. Fields and text being typed keep their own keys. */
export function useShortcuts() {
  const editor = useEditor()

  useEffect(() => {
    const { store, actions } = editor
    let toolBeforeSpace: Tool | null = null

    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || isTextField(event.target)) return
      if (event.target instanceof Element && event.target.closest('dialog')) return
      const isCommand = event.ctrlKey || event.metaKey
      // Arrows and letters move between the choices of a radio or a select.
      if (!isCommand && isField(event.target)) return
      const action = isCommand ? findCommand(event) : findPlainAction(event)
      if (!action) return
      event.preventDefault()
      action()
    }

    function findCommand(event: KeyboardEvent): (() => void) | null {
      switch (event.key.toLowerCase()) {
        case 'z':
          return event.shiftKey ? store.redo : store.undo
        case 'y':
          return store.redo
        case 'd':
          return actions.duplicate
        case 'a':
          return actions.selectSiblings
        case '=':
        case '+':
          return () => zoomBy(editor, 1.25)
        case '-':
          return () => zoomBy(editor, 0.8)
        case '0':
          return () => zoomTo(editor, 1)
        default:
          return null
      }
    }

    function findPlainAction(event: KeyboardEvent): (() => void) | null {
      const arrow = ARROWS[event.key]
      if (arrow) {
        if (store.getState().selection.length === 0) return null
        const step = event.shiftKey ? 10 : 1
        return () => actions.nudge(arrow[0] * step, arrow[1] * step)
      }
      if (event.shiftKey) {
        if (event.key.toLowerCase() === 'a') return actions.toggleLayout
        return event.code === 'Digit1' ? () => zoomToFit(editor) : null
      }
      // Enter and Space already press a focused button.
      const isOnButton = event.target instanceof Element && event.target.closest('button, a')
      if (isOnButton && (event.key === 'Enter' || event.key === ' ')) return null
      const tool = TOOL_KEYS[event.key.toLowerCase()]
      if (tool) return () => store.setTool(tool)
      switch (event.key) {
        case 'Delete':
        case 'Backspace':
          // With some words highlighted, such as in the chat, deleting a layer is not what is meant.
          return getSelection()?.isCollapsed === false ? null : actions.remove
        case 'Escape':
          return handleEscape
        case 'Enter':
          return handleEnter
        case ']':
          return () => actions.restack(1)
        case '[':
          return () => actions.restack(-1)
        case ' ':
          return () => {
            if (event.repeat || toolBeforeSpace) return
            toolBeforeSpace = store.getState().tool
            store.setTool('hand')
          }
        default:
          return null
      }
    }

    function handleEscape() {
      if (store.getState().tool === 'select') actions.selectParent()
      else store.setTool('select')
    }

    function handleEnter() {
      const { document, selection } = store.getState()
      const [id, ...others] = selection
      const node = id === undefined ? undefined : document.nodes.get(id)
      if (node?.type === 'text' && others.length === 0) {
        store.setTyping({ id: node.id, isNew: false })
      } else {
        actions.selectChildren()
      }
    }

    function releaseSpace() {
      if (toolBeforeSpace) store.setTool(toolBeforeSpace)
      toolBeforeSpace = null
    }

    function handleKeyUp(event: KeyboardEvent) {
      if (event.key === ' ') releaseSpace()
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    // Switching windows while holding Space means the key is never seen going up.
    window.addEventListener('blur', releaseSpace)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', releaseSpace)
    }
  }, [editor])
}

function isField(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('input, textarea, select') !== null
}

function isTextField(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true
  if (target instanceof HTMLInputElement) return ['text', 'password'].includes(target.type)
  return target instanceof HTMLElement && target.isContentEditable
}
