import { Inflate, unzipSync } from 'fflate'
import { Decompress } from 'fzstd'
import { compileSchema, decodeBinarySchema, type Schema } from 'kiwi-schema'
import { FigError } from './fig-error'
import { isRecord } from './is-record'
import { readRecords, type RawRecord } from './raw-node'

const MB = 1024 * 1024
const MAX_SCHEMA_BYTES = 8 * MB
const MAX_CANVAS_BYTES = 512 * MB
const MAX_IMAGE_BYTES = 256 * MB
const PUSH_BYTES = 64 * 1024

const DAMAGED = 'This .fig file looks damaged. Try saving it from Figma again.'
const TOO_LARGE = 'This design is too large to open. Try a file with fewer pages.'

export type FigContents = {
  nodes: RawRecord[]
  /** Binary data that layers point to by index, such as outlines. */
  blobs: RawRecord[]
}

/**
 * Reads the layers of a .fig file.
 *
 * A .fig file is usually a ZIP holding `canvas.fig`, though older ones are just the canvas.
 * The canvas is an 8-byte name, a version, then length-prefixed chunks. The first chunk is
 * a Kiwi schema and the second is the design, encoded with that schema.
 */
export function decodeFig(bytes: Uint8Array): FigContents {
  const [schemaChunk, designChunk] = readChunks(isZip(bytes) ? unzipCanvas(bytes) : bytes)
  if (!schemaChunk || !designChunk) throw new FigError(DAMAGED)

  const schema = decodeBinarySchema(decompress(schemaChunk, MAX_SCHEMA_BYTES))
  assertSafeSchema(schema)

  const codec: unknown = compileSchema(schema)
  if (!isRecord(codec) || typeof codec.decodeMessage !== 'function') throw new FigError(DAMAGED)
  const message: unknown = codec.decodeMessage(decompress(designChunk, MAX_CANVAS_BYTES))
  if (!isRecord(message) || !Array.isArray(message.nodeChanges)) throw new FigError(DAMAGED)

  return {
    nodes: readRecords(message.nodeChanges).filter((node) => node.phase !== 'REMOVED'),
    blobs: readRecords(message.blobs),
  }
}

/** Unzips only the images asked for, since a design file can hold many unused ones. */
export function extractImages(bytes: Uint8Array, ids: Set<string>): Map<string, Uint8Array> {
  if (!isZip(bytes)) return new Map()
  let total = 0
  const files = unzipSync(bytes, {
    filter: (entry) => {
      if (!ids.has(imageId(entry.name))) return false
      total += entry.originalSize
      if (total > MAX_IMAGE_BYTES) throw new FigError('The images in this frame are too large.')
      return true
    },
  })
  return new Map(Object.entries(files).map(([name, data]) => [imageId(name), data]))
}

function imageId(path: string): string {
  return path.startsWith('images/') ? path.slice('images/'.length).toLowerCase() : ''
}

function isZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b
}

function unzipCanvas(bytes: Uint8Array): Uint8Array {
  const files = unzipSync(bytes, {
    filter: (entry) => {
      if (entry.name !== 'canvas.fig') return false
      if (entry.originalSize > MAX_CANVAS_BYTES) throw new FigError(TOO_LARGE)
      return true
    },
  })
  const canvas = files['canvas.fig']
  if (!canvas) throw new FigError('This file has no Figma design inside it.')
  return canvas
}

function readChunks(canvas: Uint8Array): Uint8Array[] {
  const kind = new TextDecoder().decode(canvas.subarray(0, 8))
  if (kind !== 'fig-kiwi') {
    throw new FigError(
      kind.startsWith('fig-')
        ? 'Only Figma Design files are supported, not FigJam, Slides or other types.'
        : 'This is not a Figma file, even though its name ends in .fig.',
    )
  }

  const view = new DataView(canvas.buffer, canvas.byteOffset, canvas.byteLength)
  const chunks: Uint8Array[] = []
  let offset = 12 // after the name and the version
  while (offset + 4 <= canvas.length) {
    const start = offset + 4
    const end = start + view.getUint32(offset, true)
    if (end > canvas.length) throw new FigError(DAMAGED)
    chunks.push(canvas.subarray(start, end))
    offset = end
  }
  return chunks
}

/** Decompresses in steps, so a small file that expands without end is stopped early. */
function decompress(data: Uint8Array, maxBytes: number): Uint8Array {
  const parts: Uint8Array[] = []
  let size = 0
  const collect = (part: Uint8Array) => {
    size += part.length
    if (size > maxBytes) throw new FigError(TOO_LARGE)
    // Copied because the decompressors may reuse their buffers.
    parts.push(part.slice())
  }

  const stream = isZstd(data) ? new Decompress(collect) : new Inflate(collect)
  for (let start = 0; start < data.length; start += PUSH_BYTES) {
    const end = start + PUSH_BYTES
    stream.push(data.subarray(start, end), end >= data.length)
  }

  const result = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    result.set(part, offset)
    offset += part.length
  }
  return result
}

function isZstd(data: Uint8Array): boolean {
  return data[0] === 0x28 && data[1] === 0xb5 && data[2] === 0x2f && data[3] === 0xfd
}

/**
 * Kiwi turns the schema into JavaScript source and runs it. The schema comes from the file,
 * so a crafted name could run code. Only plain identifiers are let through.
 */
function assertSafeSchema(schema: Schema) {
  const names = schema.definitions.flatMap((definition) => [
    definition.name,
    ...definition.fields.flatMap((field) => [field.name, field.type]),
  ])
  for (const name of [schema.package, ...names]) {
    if (name !== null && (!/^[A-Za-z_]\w*$/.test(name) || name === '__proto__')) {
      throw new FigError(DAMAGED)
    }
  }
}
