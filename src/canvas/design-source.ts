import { createContext, use, useCallback, useSyncExternalStore } from 'react'
import { childrenOf, type DesignDocument } from '../design/design-document'
import type { DesignNode } from '../design/design-node'

/** Where the canvas gets its nodes from: a design being edited, or one that never changes. */
export type DesignSource = {
  subscribe: (listener: () => void) => () => void
  getDocument: () => DesignDocument
  imageUrls: ReadonlyMap<string, string>
}

export const DesignSourceContext = createContext<DesignSource | null>(null)

export function useDesignSource(): DesignSource {
  const source = use(DesignSourceContext)
  if (!source) throw new Error('A node can only be drawn inside a DesignSourceContext.')
  return source
}

/** Each node listens for its own changes, so an edit only redraws what it touched. */
export function useNode(id: string): DesignNode | undefined {
  const { subscribe, getDocument } = useDesignSource()
  return useSyncExternalStore(
    subscribe,
    useCallback(() => getDocument().nodes.get(id), [getDocument, id]),
  )
}

export function useChildren(id: string | null): readonly DesignNode[] {
  const { subscribe, getDocument } = useDesignSource()
  return useSyncExternalStore(
    subscribe,
    useCallback(() => childrenOf(getDocument(), id), [getDocument, id]),
  )
}

export function createStaticSource(
  document: DesignDocument,
  imageUrls: ReadonlyMap<string, string>,
): DesignSource {
  return { subscribe: () => () => {}, getDocument: () => document, imageUrls }
}
