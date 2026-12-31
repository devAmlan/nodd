import { useCallback, useEffect, useRef, useState } from 'react'
import { saveDesign } from '../storage/design-storage'
import type { EditorStore } from './editor-store'

export type SaveStatus = 'saved' | 'saving' | 'failed'

const SAVE_AFTER = 300

/** Saves shortly after each edit, and at once when the page is being left. */
export function useAutosave(id: string, name: string, store: EditorStore) {
  const [status, setStatus] = useState<SaveStatus>('saved')
  const written = useRef({ name, document: store.getState().saved })
  const latestName = useRef(name)

  const save = useCallback(async () => {
    const document = store.getState().saved
    const next = { name: latestName.current, document }
    if (written.current.name === next.name && written.current.document === document) return
    const previous = written.current
    written.current = next
    setStatus('saving')
    try {
      await saveDesign(id, next.name, [...document.nodes.values()])
      // An edit made in the meantime has its own save on the way.
      if (written.current === next) setStatus('saved')
    } catch {
      // Forgetting this save means the next edit, or a retry, writes everything again.
      if (written.current === next) written.current = previous
      setStatus('failed')
    }
  }, [id, store])

  useEffect(() => {
    let timer: number | undefined
    let seen = store.getState().saved
    const unsubscribe = store.subscribe(() => {
      const { saved } = store.getState()
      if (saved === seen) return
      seen = saved
      setStatus('saving')
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void save(), SAVE_AFTER)
    })
    const saveNow = () => void save()
    window.addEventListener('pagehide', saveNow)
    window.document.addEventListener('visibilitychange', saveNow)
    return () => {
      unsubscribe()
      window.clearTimeout(timer)
      window.removeEventListener('pagehide', saveNow)
      window.document.removeEventListener('visibilitychange', saveNow)
      void save()
    }
  }, [store, save])

  // A new name is saved at once, so that the list of designs never shows the old one.
  useEffect(() => {
    latestName.current = name
    void save()
  }, [name, save])

  return { status, retry: save }
}
