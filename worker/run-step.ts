import { generateText, jsonSchema, modelMessageSchema, tool, type LanguageModel } from 'ai'
import { z } from 'zod'
import type { StepResult } from '../src/agent/protocol'
import { TOOLS } from '../src/agent/tool-schemas'
import { INSTRUCTIONS } from './instructions'

/**
 * The tools run in the browser, where the design is. The input is not checked here either: the
 * browser can answer a bad call with a better explanation.
 */
const tools = Object.fromEntries(
  Object.entries(TOOLS).map(([name, { description, input }]) => [
    name,
    tool({
      description,
      inputSchema: jsonSchema<unknown>(() => {
        const { $schema: _, ...schema } = z.toJSONSchema(input)
        return schema
      }),
    }),
  ]),
)

const messagesSchema = z.array(modelMessageSchema)

export type Step = { model: LanguageModel; name: string; messages: unknown[]; signal: AbortSignal }

/** Asks the model for its next move: some tool calls, or a final reply. */
export async function runStep({ model, name, messages, signal }: Step): Promise<StepResult> {
  const result = await generateText({
    model,
    instructions: INSTRUCTIONS,
    messages: messagesSchema.parse(messages).filter(({ role }) => role !== 'system'),
    tools,
    abortSignal: signal,
    maxOutputTokens: 16_000,
  })
  return {
    messages: result.responseMessages,
    // The SDK has already answered calls that it could not read at all.
    toolCalls: result.toolCalls
      .filter((call) => !call.invalid)
      .map(({ toolCallId, toolName, input }) => ({ id: toolCallId, name: toolName, input })),
    text: result.text,
    modelName: name,
    tokens: result.usage.totalTokens ?? 0,
  }
}

/** Whether the model can call a tool, which the whole editor depends on. */
export async function canCallTools(model: LanguageModel, signal: AbortSignal): Promise<boolean> {
  const result = await generateText({
    model,
    prompt: 'Call the ready tool with the word "yes".',
    tools: { ready: tool({ inputSchema: z.object({ word: z.string() }) }) },
    abortSignal: signal,
    maxOutputTokens: 2000,
  })
  return result.toolCalls.some(({ toolName, invalid }) => toolName === 'ready' && !invalid)
}
