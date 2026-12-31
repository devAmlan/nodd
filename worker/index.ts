import { APICallError, RetryError } from 'ai'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { stepRequestSchema, testRequestSchema } from '../src/agent/protocol'
import { chooseModel, freeModelName, type Settings } from './models'
import { canCallTools, runStep } from './run-step'

const app = new Hono<{ Bindings: Settings }>().basePath('/api/agent')

app.use(bodyLimit({ maxSize: 2_000_000, onError: (c) => c.json({ error: 'That is too much at once.' }, 413) }))

app.get('/status', (c) => c.json({ freeModel: freeModelName(c.env) }))

app.post('/step', async (c) => {
  const request = stepRequestSchema.safeParse(await c.req.json().catch(() => null))
  if (!request.success) return c.json({ error: 'The request could not be read.' }, 400)
  const { messages, ownModel } = request.data
  const chosen = chooseModel(c.env, ownModel)
  if (!chosen) {
    return c.json({ error: 'The free model is not set up. Use your own model instead.' }, 503)
  }
  try {
    return c.json(await runStep({ ...chosen, messages, signal: c.req.raw.signal }))
  } catch (error) {
    return c.json({ error: explain(error, ownModel !== null) }, 502)
  }
})

app.post('/test', async (c) => {
  const request = testRequestSchema.safeParse(await c.req.json().catch(() => null))
  if (!request.success) return c.json({ error: 'Fill in the model and the key.' }, 400)
  const chosen = chooseModel(c.env, request.data.ownModel)
  if (!chosen) return c.json({ error: 'Fill in the model and the key.' }, 400)
  try {
    const works = await canCallTools(chosen.model, c.req.raw.signal)
    return c.json({
      works,
      message: works
        ? `${chosen.name} works with the editor.`
        : `${chosen.name} answered, but did not use the tools that editing needs. Try another model.`,
    })
  } catch (error) {
    return c.json({ works: false, message: explain(error, true) })
  }
})

export default app

/** Never logs the error, because the request inside it can hold a key. */
function explain(error: unknown, isOwn: boolean): string {
  const cause = RetryError.isInstance(error) ? error.lastError : error
  if (!APICallError.isInstance(cause)) return 'The model’s answer could not be read. Try again.'
  if (isOwn) return `Your provider said: ${cause.message}`
  return cause.statusCode === 429
    ? 'The free model has reached its limit for now. Try again later, or use your own model.'
    : 'The free model is not answering right now. Try again, or use your own model.'
}
