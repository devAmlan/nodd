import type { DesignDocument } from '../design/design-document'
import type { DesignNode, TextStyle } from '../design/design-node'
import type { Rect } from './geometry'

export type NewNodeType = 'frame' | 'rect' | 'ellipse' | 'text'

const NAMES = { frame: 'Frame', rect: 'Rectangle', ellipse: 'Ellipse', text: 'Text' }

const TEXT_STYLE: TextStyle = {
  fontFamily: 'Inter',
  fontWeight: 400,
  italic: false,
  fontSize: 16,
  lineHeight: 24,
  letterSpacing: 0,
  decoration: 'none',
  textCase: 'none',
  color: '#18201b',
}

type NewNode = {
  type: NewNodeType
  name?: string
  parentId: string | null
  order: string
  position: DesignNode['position']
  rect: Rect
}

export function createNode({ type, name, rect, ...place }: NewNode): DesignNode {
  const base = {
    id: crypto.randomUUID(),
    name: name ?? NAMES[type],
    ...place,
    ...rect,
    opacity: 1,
    shadows: [],
  }
  const fixed = { width: 'fixed', height: 'fixed' } as const
  const box = { sizing: fixed, radius: [0, 0, 0, 0] satisfies [number, number, number, number] }
  switch (type) {
    case 'frame':
      return { ...base, ...box, type, clip: true, fills: [{ type: 'solid', color: '#ffffff' }] }
    case 'rect':
    case 'ellipse':
      return { ...base, ...box, type, fills: [{ type: 'solid', color: '#d5dad6' }] }
    case 'text': {
      // A drawn box sets the width. A click leaves the text to set its own.
      const isDrawn = rect.width > 0
      return {
        ...base,
        type,
        sizing: { width: isDrawn ? 'fixed' : 'hug', height: 'hug' },
        runs: [{ text: '', style: TEXT_STYLE }],
        paragraphSpacing: 0,
        align: 'left',
        verticalAlign: 'top',
        wrap: isDrawn,
      }
    }
  }
}

/** Such as "Frame 3", using the first number that is free. */
export function nextName(document: DesignDocument, type: NewNodeType): string {
  const taken = new Set([...document.nodes.values()].map(({ name }) => name))
  let number = 1
  while (taken.has(`${NAMES[type]} ${number}`)) number += 1
  return `${NAMES[type]} ${number}`
}
