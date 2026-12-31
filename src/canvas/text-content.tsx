import { createContext, use, useEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react'
import type { TextNode, TextRun, TextStyle } from '../design/design-node'

/** Set by the editor while the text of one node is being typed in. */
export type TextTyping = {
  id: string
  /** Receives the new text, or null if nothing was typed. */
  onFinish: (text: string | null) => void
}

export const TextTypingContext = createContext<TextTyping | null>(null)

export function TextContent({ node }: { node: TextNode }) {
  const typing = use(TextTypingContext)
  // Typing changes the page behind React's back, so each mode gets its own element.
  return typing?.id === node.id ? (
    <TextInput key="input" node={node} onFinish={typing.onFinish} />
  ) : (
    <div key="view">
      <Paragraphs node={node} />
    </div>
  )
}

function TextInput({ node, onFinish }: { node: TextNode; onFinish: TextTyping['onFinish'] }) {
  const input = useRef<HTMLDivElement>(null)
  const hasTyped = useRef(false)
  // What is on the page is what the user typed, so later changes must not redraw it.
  const initial = useRef(node)
  const first = node.runs[0]?.style

  useEffect(() => {
    const element = input.current
    if (!element) return
    element.focus({ preventScroll: true })
    getSelection()?.selectAllChildren(element)
  }, [])

  function handleBlur() {
    const text = input.current?.innerText.replaceAll('\u200b', '') ?? ''
    // The browser keeps an extra line break at the end, so that the last line can be typed on.
    onFinish(hasTyped.current ? text.replace(/\n$/, '') : null)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // Letters and Delete belong to the text here, not to the editor's shortcuts.
    event.stopPropagation()
    if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
      event.preventDefault()
      event.currentTarget.blur()
    }
  }

  return (
    <div
      ref={input}
      role="textbox"
      aria-label={`Text of ${node.name}`}
      aria-multiline="true"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      onInput={() => {
        hasTyped.current = true
      }}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      style={{
        ...(first && textStyle(first)),
        display: 'block',
        minWidth: 1,
        minHeight: first?.lineHeight,
        outline: 'none',
        cursor: 'text',
        userSelect: 'text',
      }}
    >
      <Paragraphs node={initial.current} />
    </div>
  )
}

function Paragraphs({ node }: { node: TextNode }) {
  if (node.runs.every(({ text }) => text === '')) return null
  // Only split when needed, so that plain text stays one block.
  const paragraphs = node.paragraphSpacing > 0 ? splitParagraphs(node.runs) : [node.runs]
  return paragraphs.map((runs, index) => {
    // The block sets the smallest line height, so it needs the first run's font and size.
    const first = runs[0]?.style
    return (
      <div
        key={index}
        style={{
          font: first && `${first.fontSize}px/${first.lineHeight}px "${first.fontFamily}"`,
          marginTop: index > 0 ? node.paragraphSpacing : undefined,
        }}
      >
        {runs.map((run, position) => (
          <TextSpan key={position} run={run} isLast={position === runs.length - 1} />
        ))}
      </div>
    )
  })
}

function TextSpan({ run: { text, style }, isLast }: { run: TextRun; isLast: boolean }) {
  return (
    <span
      style={{
        ...textStyle(style),
        // CSS also adds the spacing after the last letter. Figma does not.
        marginRight: isLast ? -style.letterSpacing || undefined : undefined,
      }}
    >
      {text}
    </span>
  )
}

function textStyle(style: TextStyle): CSSProperties {
  return {
    fontFamily: `"${style.fontFamily}", sans-serif`,
    fontWeight: style.fontWeight,
    fontStyle: style.italic ? 'italic' : undefined,
    fontSize: style.fontSize,
    lineHeight: `${style.lineHeight}px`,
    letterSpacing: style.letterSpacing || undefined,
    textDecoration: style.decoration === 'none' ? undefined : style.decoration,
    textTransform: style.textCase === 'none' ? undefined : style.textCase,
    color: style.color,
  }
}

function splitParagraphs(runs: TextRun[]): TextRun[][] {
  const paragraphs: TextRun[][] = [[]]
  for (const { text, style } of runs) {
    text.split('\n').forEach((part, index) => {
      if (index > 0) paragraphs.push([])
      paragraphs.at(-1)?.push({ text: part, style })
    })
  }
  // A zero-width space keeps an empty paragraph as tall as a line.
  return paragraphs.map((paragraph) =>
    paragraph.every(({ text }) => text === '')
      ? paragraph.slice(0, 1).map((run) => ({ ...run, text: '\u200b' }))
      : paragraph,
  )
}
