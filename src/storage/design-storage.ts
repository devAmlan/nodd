import { z } from 'zod'
import { normalizeNodes } from '../design/design-document'
import type { DesignNode } from '../design/design-node'
import { nodeSchema } from '../design/design-schema'

/** Designs are kept in this browser only, until Nodd has a server to save them to. */
const DATABASE = 'nodd'
const STORES = ['summaries', 'contents', 'images'] as const
type StoreName = (typeof STORES)[number]

const summarySchema = z.object({ id: z.string(), name: z.string(), updatedAt: z.number() })
const contentsSchema = z.object({ id: z.string(), nodes: z.array(nodeSchema) })
const imagesSchema = z.object({ id: z.string(), files: z.map(z.string(), z.instanceof(Blob)) })

export type DesignSummary = z.infer<typeof summarySchema>

export type StoredDesign = DesignSummary & {
  nodes: DesignNode[]
  /** Image files by asset ID. */
  images: ReadonlyMap<string, Blob>
}

let opening: Promise<IDBDatabase> | null = null

function openDatabase(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => {
      for (const name of STORES) request.result.createObjectStore(name, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch((error: unknown) => {
    // Lets the next call try again.
    opening = null
    throw error
  })
  return opening
}

/** Saves every record, or none of them. */
async function write(records: [StoreName, object][]): Promise<void> {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(
      records.map(([name]) => name),
      'readwrite',
    )
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    for (const [name, record] of records) transaction.objectStore(name).put(record)
  })
}

async function read(
  name: StoreName,
  query: (store: IDBObjectStore) => IDBRequest,
): Promise<unknown> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = query(database.transaction(name).objectStore(name))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function createDesign(
  name: string,
  nodes: DesignNode[],
  images: ReadonlyMap<string, Blob> = new Map(),
): Promise<string> {
  const id = crypto.randomUUID()
  await write([
    ['summaries', { id, name, updatedAt: Date.now() }],
    ['contents', { id, nodes: normalizeNodes(nodes) }],
    ['images', { id, files: images }],
  ])
  return id
}

/** Images never change after an import, so they are not written again. */
export async function saveDesign(id: string, name: string, nodes: DesignNode[]): Promise<void> {
  // It may have been deleted in another tab. Saving would bring it back without its images.
  if ((await read('summaries', (store) => store.getKey(id))) === undefined) {
    throw new Error('This design has been deleted.')
  }
  await write([
    ['summaries', { id, name, updatedAt: Date.now() }],
    ['contents', { id, nodes }],
  ])
}

/** Deletes a design and its images for good. */
export async function deleteDesign(id: string): Promise<void> {
  const database = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORES, 'readwrite')
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    for (const name of STORES) transaction.objectStore(name).delete(id)
  })
}

/** Returns null if this browser has no such design. */
export async function loadDesign(id: string): Promise<StoredDesign | null> {
  const [summary, contents, images] = await Promise.all([
    read('summaries', (store) => store.get(id)),
    read('contents', (store) => store.get(id)),
    read('images', (store) => store.get(id)),
  ])
  if (summary === undefined || contents === undefined) return null
  return {
    ...summarySchema.parse(summary),
    nodes: contentsSchema.parse(contents).nodes,
    images: images === undefined ? new Map() : imagesSchema.parse(images).files,
  }
}

/** Newest first. */
export async function listDesigns(): Promise<DesignSummary[]> {
  const summaries = z.array(summarySchema).parse(await read('summaries', (store) => store.getAll()))
  return summaries.sort((a, b) => b.updatedAt - a.updatedAt)
}
