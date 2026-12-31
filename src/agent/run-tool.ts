import { childrenOf, pathTo, subtreeOf, topmost, type DesignDocument } from '../design/design-document'
import type { DesignNode, TextStyle } from '../design/design-node'
import { applyOperations, update, type Operation } from '../design/operations'
import { ordersAt, placeNodes } from '../editor/place-nodes'
import { changeNode } from './change-node'
import { describeTree, findNodes } from './describe-design'
import type { Draft } from './draft'
import { findProblems, newProblems, type Problem } from './find-problems'
import { groupBy } from './group-by'
import { htmlToNodes } from './html-to-nodes'
import type { ToolCall } from './protocol'
import { isToolName, TOOLS, type ToolName } from './tool-schemas'

const MAX_PROBLEMS = 20

/** Runs one tool call on the draft. A mistake comes back as text the model can learn from. */
export async function runTool(draft: Draft, { name, input }: ToolCall): Promise<string> {
  if (!isToolName(name)) return `Error: there is no tool called ${name}. Use: ${Object.keys(TOOLS).join(', ')}.`
  try {
    return await run(draft, name, input)
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'It could not be done.'
    return `Error, nothing was changed. ${reason}`
  }
}

async function run(draft: Draft, name: ToolName, input: unknown): Promise<string> {
  const document = draft.getDocument()
  const measured = draft.getMeasured()
  switch (name) {
    case 'get_tree': {
      const { id, depth } = read('get_tree', input)
      if (id) need(document, id)
      return describeTree(document, measured, id ?? null, depth ?? 3) || 'The design is empty.'
    }
    case 'find_nodes': {
      const search = read('find_nodes', input)
      if (search.inside) need(document, search.inside)
      return findNodes(document, measured, search)
    }
    case 'check_design': {
      const { id } = read('check_design', input)
      need(document, id)
      return listProblems(findProblems(document, measured, id)) || 'No problems found.'
    }
    case 'write_html':
      return writeHtml(draft, read('write_html', input))
    case 'update_nodes': {
      const { change, updates } = read('update_nodes', input)
      let next = document
      const operations = updates.flatMap(({ id, set }) => {
        const added = changeNode(next, id, set, draft.rectOf)
        next = applyOperations(next, added)
        return added
      })
      return write(draft, change, operations, 'Updated.')
    }
    case 'move_nodes': {
      const { change, ids, parentId, beforeId } = read('move_nodes', input)
      for (const id of ids) need(document, id)
      needFrame(document, parentId, beforeId)
      const inside = pathTo(document, parentId)
      if (inside.some(({ id }) => ids.includes(id))) {
        throw new Error('A layer cannot be moved inside itself.')
      }
      const spot = { parentId, beforeId: beforeId ?? null }
      const nodes = topmost(document, ids)
      return write(draft, change, placeNodes(document, nodes, spot, draft.rectOf), 'Moved.')
    }
    case 'delete_nodes': {
      const { change, ids } = read('delete_nodes', input)
      for (const id of ids) need(document, id)
      const operations = topmost(document, ids).map(
        ({ id }): Operation => ({ op: 'delete', nodes: subtreeOf(document, id) }),
      )
      return write(draft, change, operations, 'Deleted.')
    }
  }
}

type InputOf<T extends ToolName> = (typeof TOOLS)[T]['input']['_output']

function read<T extends ToolName>(name: T, input: unknown): InputOf<T> {
  const { input: schema, example } = TOOLS[name]
  const result = schema.safeParse(input)
  // The schema was looked up by the same name, which TypeScript does not follow.
  if (result.success) return result.data as InputOf<T>
  const issues = result.error.issues
    .slice(0, 5)
    .map(({ path, message }) => `${path.join('.') || 'input'}: ${message}`)
  const fields = Object.keys(schema.shape).join(', ')
  throw new Error(`${issues.join('. ')}. ${name} accepts: ${fields}. Example: ${example}`)
}

function need(document: DesignDocument, id: string): DesignNode {
  const node = document.nodes.get(id)
  if (!node) throw new Error(`There is no layer with the ID ${id}. Use find_nodes to look for it.`)
  return node
}

function needFrame(document: DesignDocument, id: string, beforeId?: string | null) {
  const node = need(document, id)
  if (node.type !== 'frame') {
    throw new Error(`${id} is a ${node.type}. Only a frame can hold layers. Its parent is ${node.parentId}.`)
  }
  if (beforeId && need(document, beforeId).parentId !== id) {
    throw new Error(`${beforeId} is not directly inside ${id}.`)
  }
  return node
}

/** Writes to the draft, and says which problems that caused. */
async function write(
  draft: Draft,
  label: string,
  operations: readonly Operation[],
  done: string,
): Promise<string> {
  if (operations.length === 0) return 'Nothing to change. It is already like that.'
  const before = draft.getProblems()
  await draft.write(label, operations)
  return withProblems(done, newProblems(draft.getProblems(), before))
}

function withProblems(done: string, problems: readonly Problem[]): string {
  return problems.length > 0 ? `${done} This caused problems:\n${listProblems(problems)}` : done
}

export function listProblems(problems: readonly Problem[]): string {
  const lines = problems.slice(0, MAX_PROBLEMS).map(({ text }) => `- ${text}`)
  if (problems.length > MAX_PROBLEMS) lines.push(`- and ${problems.length - MAX_PROBLEMS} more`)
  return lines.join('\n')
}

async function writeHtml(
  draft: Draft,
  { change, html, parentId, beforeId, replaceId }: InputOf<'write_html'>,
): Promise<string> {
  const document = draft.getDocument()
  if (parentId && replaceId) {
    throw new Error('Give either parentId, to add, or replaceId, to replace, but not both.')
  }
  const old = replaceId ? need(document, replaceId) : null
  const holderId = old ? old.parentId : (parentId ?? null)
  const holder = holderId === null ? null : needFrame(document, holderId, beforeId)
  const rootId = old?.id ?? newId(document)
  const isPlaced = old ? old.position === 'flow' : true
  const layout = isPlaced ? (holder?.layout ?? null) : null
  const rect = old && draft.rectOf(old.id)
  const converted = htmlToNodes(html, {
    rootId,
    parentId: holderId,
    order: old?.order ?? ordersAt(document, { parentId: holderId, beforeId: beforeId ?? null }, 1)[0] ?? '',
    layout,
    parentHugsWidth: holder?.sizing.width === 'hug',
    fallback: {
      name: old?.name ?? null,
      // A new screen goes beside the others.
      x: old?.x ?? (holder ? 0 : rightOfScreens(draft)),
      y: old?.y ?? 0,
      width: old && { sizing: old.sizing.width === 'hug' ? 'fixed' : old.sizing.width, value: rect?.width ?? old.width },
      // A whole screen keeps its height. Anything smaller grows with what is put in it.
      height: old && old.parentId === null ? { sizing: 'fixed', value: rect?.height ?? old.height } : null,
    },
    text: nearbyText(document, old?.id ?? holderId),
    newId: () => newId(document),
  })

  const removed = old ? subtreeOf(document, old.id) : []
  const kept = converted.kept.flatMap(({ id, parentId, order, position }) => {
    const node = removed.find((other) => other.id === id && other !== old)
    if (!node) throw new Error(`layer:${id} is not inside ${old?.id ?? 'the layer being replaced'}. Only layers from there can be kept.`)
    const box = draft.rectOf(id) ?? node
    const [top, ...inside] = subtreeOf(document, id)
    if (!top) return []
    return [
      {
        ...top,
        parentId,
        order,
        position,
        width: box.width,
        height: box.height,
        sizing: {
          width: top.sizing.width === 'fill' ? ('fixed' as const) : top.sizing.width,
          height: top.sizing.height === 'fill' ? ('fixed' as const) : top.sizing.height,
        },
      },
      ...inside,
    ]
  })
  if (new Set(kept.map(({ id }) => id)).size < kept.length) {
    throw new Error('Each existing layer can only be used once.')
  }

  const before = draft.getProblems()
  await draft.write(change, [
    ...(removed.length > 0 ? [{ op: 'delete', nodes: removed } as const] : []),
    ...[...converted.nodes, ...kept].map((node) => ({ op: 'create', node }) as const),
  ])
  await draft.write(change, recordSizes(draft, converted.nodes))
  const tree = describeTree(draft.getDocument(), draft.getMeasured(), rootId, 3)
  const ignored =
    converted.ignored.length > 0 ? `\nNot supported, so left out: ${converted.ignored.join(', ')}.` : ''
  return withProblems(`Written:\n${tree}${ignored}`, newProblems(draft.getProblems(), before))
}

function rightOfScreens(draft: Draft): number {
  const edges = childrenOf(draft.getDocument(), null).map(({ id }) => {
    const rect = draft.rectOf(id)
    return rect ? rect.x + rect.width + 100 : 0
  })
  return Math.max(0, ...edges)
}

/** Only the browser knows how large a hugging or filling layer is, so that is noted afterwards. */
function recordSizes(draft: Draft, nodes: readonly DesignNode[]): Operation[] {
  return nodes.flatMap((node) => {
    const rect = draft.rectOf(node.id)
    if (!rect) return []
    const corner = node.parentId === null ? null : draft.rectOf(node.parentId)
    return update(node, {
      ...(node.sizing.width !== 'fixed' && { width: rect.width }),
      ...(node.sizing.height !== 'fixed' && { height: rect.height }),
      ...(node.position === 'flow' &&
        corner && {
          x: Math.round((rect.x - corner.x) * 100) / 100,
          y: Math.round((rect.y - corner.y) * 100) / 100,
        }),
    })
  })
}

/** The most used font and colour around a layer, so that new text matches the design. */
function nearbyText(document: DesignDocument, id: string | null): TextStyle {
  const around = id === null ? [] : pathTo(document, id).toReversed()
  for (const { id } of around) {
    const styles = subtreeOf(document, id).flatMap((node) =>
      node.type === 'text' ? (node.runs[0]?.style ?? []) : [],
    )
    if (styles.length === 0) continue
    const fontFamily = mostCommon(styles.map((style) => style.fontFamily)) ?? 'Inter'
    const color = mostCommon(styles.map((style) => style.color)) ?? '#18201b'
    return { ...PLAIN_TEXT, fontFamily, color }
  }
  return PLAIN_TEXT
}

const PLAIN_TEXT: TextStyle = {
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

function mostCommon(values: readonly string[]): string | undefined {
  const counts = [...groupBy(values, (value) => value)]
  return counts.sort(([, a], [, b]) => b.length - a.length)[0]?.[0]
}

/** Short, because the model has to read it and write it again. */
function newId(document: DesignDocument): string {
  for (;;) {
    const id = `n${crypto.randomUUID().slice(0, 8)}`
    if (!document.nodes.has(id)) return id
  }
}
