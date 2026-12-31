import { useMemo } from 'react'
import type { DesignNode } from '../design/design-node'
import type { Operation } from '../design/operations'
import { useEditor, useEditorState } from './editor-context'

export type EditSelection = <T extends DesignNode>(
  label: string,
  only: (node: DesignNode) => node is T,
  change: (node: T) => Operation[],
) => void

/** The selected layers, and a way to change all of them in one undo step. */
export function useSelectionEdit(): { nodes: DesignNode[]; edit: EditSelection } {
  const { store } = useEditor()
  const document = useEditorState('document')
  const selection = useEditorState('selection')
  const nodes = useMemo(
    () => selection.flatMap((id) => document.nodes.get(id) ?? []),
    [document, selection],
  )
  const edit: EditSelection = (label, only, change) => {
    // Read again, because several changes can arrive before the panel is redrawn.
    const { saved, selection } = store.getState()
    const operations = selection.flatMap((id) => {
      const node = saved.nodes.get(id)
      return node && only(node) ? change(node) : []
    })
    if (operations.length === 0) return
    store.commit(operations, { mergeKey: `${label} ${selection.join()}` })
  }
  return { nodes, edit }
}

/** The value that all of the items have, or null if they differ. */
export function sharedValue<T, V extends string | number>(
  items: readonly T[],
  read: (item: T) => V | undefined,
): V | null {
  const [first, ...others] = items.map(read)
  return first !== undefined && others.every((value) => value === first) ? first : null
}

export const isAny = (node: DesignNode): node is DesignNode => node.id !== ''
export const isFrame = (node: DesignNode) => node.type === 'frame'
export const isText = (node: DesignNode) => node.type === 'text'
export const isVector = (node: DesignNode) => node.type === 'vector'
export const isBox = (node: DesignNode) => 'fills' in node
