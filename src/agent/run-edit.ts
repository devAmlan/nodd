import { childrenOf, pathTo, type DesignDocument } from '../design/design-document'
import { describeNode, describeTree } from './describe-design'
import { startDraft, type Draft, type Draw, type LabelledChange } from './draft'
import { newProblems } from './find-problems'
import type { OwnModel, StepRequest, StepResult, ToolCall } from './protocol'
import { listProblems, runTool } from './run-tool'
import { isToolName, TOOLS, type ToolName } from './tool-schemas'

const MAX_REQUESTS = 10
const WARN_AT = 3

export type EditRequest = {
  prompt: string
  document: DesignDocument
  selection: readonly string[]
  /** What was asked and answered before, oldest first. */
  earlier: readonly { prompt: string; reply: string }[]
  ownModel: OwnModel | null
  draw: Draw
  ask: (request: StepRequest, signal: AbortSignal) => Promise<StepResult>
  signal: AbortSignal
  onProgress: (text: string) => void
  onActivity: (activity: {
    summary: string
    detail: string
    isEdit: boolean
    isRefused: boolean
  }) => void
}

export type EditResult = {
  changes: readonly LabelledChange[]
  reply: string
  modelName: string
  tokens: number
  /** Why it ended early. Whatever was done by then can still be reviewed. */
  stopped: string | null
}

const PROGRESS: Record<ToolName, string> = {
  get_tree: 'Reading the design',
  find_nodes: 'Looking for layers',
  write_html: 'Drawing a section',
  update_nodes: 'Changing layers',
  move_nodes: 'Moving layers',
  delete_nodes: 'Removing layers',
  check_design: 'Checking the result',
}

/** Lets a model work on a draft until it is done. The design itself is never touched. */
export async function runEdit(request: EditRequest): Promise<EditResult> {
  const { prompt, document, selection, earlier, ownModel, draw, ask, signal, onProgress, onActivity } = request
  onProgress('Reading the design')
  const draft = await startDraft(document, draw)
  const messages: unknown[] = [
    ...earlier.flatMap(({ prompt, reply }) => [
      { role: 'user', content: prompt },
      { role: 'assistant', content: reply },
    ]),
    { role: 'user', content: describeRequest(prompt, draft, selection) },
  ]
  let modelName = ''
  let tokens = 0
  let hasChecked = false
  const finish = (reply: string, stopped: string | null): EditResult => ({
    changes: draft.getChanges(),
    reply,
    modelName,
    tokens,
    stopped,
  })

  for (let left = MAX_REQUESTS - 1; left >= 0; left -= 1) {
    onProgress(messages.length > 1 && modelName ? 'Thinking about the next step' : 'Thinking')
    let step: StepResult
    try {
      step = await ask({ messages, ownModel }, signal)
    } catch (error) {
      if (signal.aborted) return finish('', 'You stopped it.')
      return finish('', error instanceof Error ? error.message : 'Something went wrong.')
    }
    modelName = step.modelName
    tokens += step.tokens
    messages.push(...step.messages)
    // A call that could not be read at all has been answered already, so the model tries again.
    const wasUnreadable = step.toolCalls.length === 0 && endsWithToolResult(step.messages)

    if (step.toolCalls.length === 0 && !wasUnreadable) {
      const problems = newProblems(draft.getProblems(), draft.baseProblems)
      if (hasChecked || problems.length === 0 || left === 0) return finish(step.text, null)
      hasChecked = true
      onProgress('Fixing problems')
      messages.push({
        role: 'user',
        content: `Your edits left these problems. Fix the ones that are not on purpose, then reply again.\n${listProblems(problems)}`,
      })
      continue
    }

    const results = []
    for (const call of step.toolCalls) {
      if (signal.aborted) return finish('', 'You stopped it.')
      onProgress(isToolName(call.name) ? PROGRESS[call.name] : 'Working')
      const answer = await runTool(draft, call)
      onActivity({ ...describeCall(call), isRefused: answer.startsWith('Error') })
      results.push({
        type: 'tool-result',
        toolCallId: call.id,
        toolName: call.name,
        output: { type: 'text', value: answer },
      })
    }
    if (results.length > 0) messages.push({ role: 'tool', content: results })
    if (left > 0 && left <= WARN_AT) {
      messages.push({
        role: 'user',
        content: `You have ${left} ${left === 1 ? 'request' : 'requests'} left. Finish what matters most, then reply.`,
      })
    }
  }
  return finish('', 'It used all of its steps before it was done.')
}

const DONE: Record<ToolName, string> = {
  get_tree: 'Read the design',
  find_nodes: 'Looked for layers',
  write_html: 'Drew a section',
  update_nodes: 'Changed layers',
  move_nodes: 'Moved layers',
  delete_nodes: 'Removed layers',
  check_design: 'Checked the result',
}

/** In the past tense, for the list of what was done. */
function describeCall({ name, input }: ToolCall) {
  if (!isToolName(name)) {
    return { summary: 'Tried something else', detail: `Tried “${name}”`, isEdit: false }
  }
  const summary = DONE[name]
  const read = (field: string): string | null => {
    if (typeof input !== 'object' || input === null) return null
    const value: unknown = new Map<string, unknown>(Object.entries(input)).get(field)
    return typeof value === 'string' && value.trim() ? value.trim().slice(0, 80) : null
  }
  const about = read('change') ?? read('query')
  const isEdit = 'change' in TOOLS[name].input.shape
  return { summary, detail: about ? `${summary}: ${about}` : summary, isEdit }
}

function endsWithToolResult(messages: readonly unknown[]): boolean {
  const last = messages.at(-1)
  return typeof last === 'object' && last !== null && 'role' in last && last.role === 'tool'
}

/** The request, with the part of the design it is most likely about. */
function describeRequest(prompt: string, draft: Draft, selection: readonly string[]): string {
  const document = draft.getDocument()
  const measured = draft.getMeasured()
  const selected = selection.flatMap((id) => document.nodes.get(id) ?? [])
  const [first] = selected
  const roots = childrenOf(document, null)
  const root = first ? pathTo(document, first.id)[0] : roots.length === 1 ? roots[0] : undefined
  const isWhole = selected.length === 0 || (selected.length === 1 && first?.parentId === null)
  const parts = [
    `The user asks:\n${prompt}`,
    isWhole
      ? 'No particular layer is selected.'
      : `Selected layers, which "this" and "it" mean:\n${selected
          .slice(0, 20)
          .map((node) => describeNode(document, measured, node))
          .join('\n')}`,
  ]
  if (selected.length === 1 && first?.type === 'frame' && !isWhole) {
    parts.push(`Inside the selected layer:\n${describeTree(document, measured, first.id, 3)}`)
  }
  parts.push(
    root
      ? `The screen it is on:\n${describeTree(document, measured, root.id, isWhole ? 3 : 1)}`
      : `The design has these screens:\n${describeTree(document, measured, null, 0) || 'None yet. Start with a new screen.'}`,
  )
  return parts.join('\n\n')
}
