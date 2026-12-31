import type { z } from 'zod'
import {
  errorSchema,
  statusSchema,
  stepResultSchema,
  testResultSchema,
  type OwnModel,
  type StepRequest,
  type StepResult,
} from './protocol'

export function askForStep(request: StepRequest, signal: AbortSignal): Promise<StepResult> {
  return send('step', stepResultSchema, request, signal)
}

export function testModel(ownModel: OwnModel): Promise<z.infer<typeof testResultSchema>> {
  return send('test', testResultSchema, { ownModel })
}

/** The name of the free model, or null if this server does not have one. */
export async function findFreeModel(): Promise<string | null> {
  return (await send('status', statusSchema)).freeModel
}

const NOT_REACHED = import.meta.env.DEV
  ? 'The AI server is not running. Stop “pnpm dev” and start it again.'
  : 'The AI server could not be reached. Check your connection and try again.'

async function send<T>(
  path: string,
  schema: z.ZodType<T>,
  body?: object,
  signal?: AbortSignal,
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/agent/${path}`, {
      ...(body && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error(NOT_REACHED)
  }
  const answer: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    // Without the server, Vite answers with an error of its own, which is not in this shape.
    const problem = errorSchema.safeParse(answer)
    throw new Error(problem.success ? problem.data.error : NOT_REACHED)
  }
  const result = schema.safeParse(answer)
  if (!result.success) throw new Error(NOT_REACHED)
  return result.data
}
