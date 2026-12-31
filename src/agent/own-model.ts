import { useSyncExternalStore } from 'react'
import type { OwnModel } from './protocol'

/** Kept in this tab's memory only, so closing or reloading the tab forgets the key. */
let current: OwnModel | null = null
const listeners = new Set<() => void>()

export function setOwnModel(model: OwnModel | null) {
  current = model
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useOwnModel(): OwnModel | null {
  return useSyncExternalStore(subscribe, () => current)
}
