import { z } from 'zod'

/** What the browser and the server say to each other. The server keeps nothing between requests. */

export const PROVIDERS = ['google', 'openai', 'anthropic', 'openrouter'] as const
export type ProviderName = (typeof PROVIDERS)[number]

const ownModelSchema = z.strictObject({
  provider: z.enum(PROVIDERS),
  model: z.string().trim().min(1).max(200),
  key: z.string().trim().min(1).max(1000),
})
/** The visitor's own model. The key is sent with each request and never stored or logged. */
export type OwnModel = z.infer<typeof ownModelSchema>

export const stepRequestSchema = z.strictObject({
  /** Checked by the AI SDK on the server, which owns their shape. */
  messages: z.array(z.unknown()).min(1).max(120),
  /** Null uses the free model. */
  ownModel: ownModelSchema.nullable(),
})
export type StepRequest = z.infer<typeof stepRequestSchema>

export const testRequestSchema = z.strictObject({ ownModel: ownModelSchema })

const toolCallSchema = z.object({ id: z.string(), name: z.string(), input: z.unknown() })
export type ToolCall = z.infer<typeof toolCallSchema>

export const stepResultSchema = z.object({
  /** Added to the conversation as they are. Some models need their own notes sent back. */
  messages: z.array(z.unknown()),
  toolCalls: z.array(toolCallSchema),
  text: z.string(),
  modelName: z.string(),
  tokens: z.number(),
})
export type StepResult = z.infer<typeof stepResultSchema>

export const statusSchema = z.object({ freeModel: z.string().nullable() })
export const testResultSchema = z.object({ works: z.boolean(), message: z.string() })

export const errorSchema = z.object({ error: z.string() })
