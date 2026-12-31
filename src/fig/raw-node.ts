import type { Matrix } from '../design/design-node'
import { IDENTITY } from '../design/matrix'
import { isRecord } from './is-record'

/** A layer, or part of one, exactly as Figma stored it. Read fields as unknown and narrow them. */
export type RawRecord = Record<string, unknown>

export function readId(guid: unknown): string | null {
  if (!isRecord(guid)) return null
  const { sessionID, localID } = guid
  if (typeof sessionID !== 'number' || typeof localID !== 'number') return null
  return `${sessionID}:${localID}`
}

export function readName(node: RawRecord): string {
  return typeof node.name === 'string' && node.name.trim() ? node.name : 'Untitled'
}

export function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function readRecords(value: unknown): RawRecord[] {
  return Array.isArray(value) ? value.filter(isRecord) : []
}

export function readMatrix(value: unknown): Matrix {
  if (!isRecord(value)) return IDENTITY
  return {
    a: readNumber(value.m00, 1),
    b: readNumber(value.m10, 0),
    c: readNumber(value.m01, 0),
    d: readNumber(value.m11, 1),
    e: readNumber(value.m02, 0),
    f: readNumber(value.m12, 0),
  }
}

export function readPosition(node: RawRecord): string {
  const parent = node.parentIndex
  return isRecord(parent) && typeof parent.position === 'string' ? parent.position : ''
}

/** Position keys sort by character code, so localeCompare would give the wrong order. */
export function byPosition(a: RawRecord, b: RawRecord): number {
  const left = readPosition(a)
  const right = readPosition(b)
  return left < right ? -1 : left > right ? 1 : 0
}

export type NodeIndex = {
  byId: Map<string, RawRecord>
  /** Children by parent ID, back to front. */
  childrenOf: Map<string, RawRecord[]>
  /** Styles, variables and variable collections by their library key. */
  byKey: Map<string, RawRecord>
}

export function indexNodes(nodes: RawRecord[]): NodeIndex {
  const byId = new Map<string, RawRecord>()
  const childrenOf = new Map<string, RawRecord[]>()
  const byKey = new Map<string, RawRecord>()
  for (const node of nodes) {
    const id = readId(node.guid)
    if (id) byId.set(id, node)
    const isShared =
      node.styleType !== undefined || node.type === 'VARIABLE' || node.type === 'VARIABLE_SET'
    if (isShared && typeof node.key === 'string' && node.key) byKey.set(node.key, node)
    const parentId = isRecord(node.parentIndex) ? readId(node.parentIndex.guid) : null
    if (!parentId) continue
    const siblings = childrenOf.get(parentId)
    if (siblings) siblings.push(node)
    else childrenOf.set(parentId, [node])
  }
  for (const siblings of childrenOf.values()) siblings.sort(byPosition)
  return { byId, childrenOf, byKey }
}
