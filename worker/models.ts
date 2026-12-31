import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogle } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import type { LanguageModel } from 'ai'
import type { OwnModel } from '../src/agent/protocol'

export type Settings = { GEMINI_API_KEY?: string }

const FREE_MODEL = { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' }

export type ChosenModel = { model: LanguageModel; name: string }

export function freeModelName({ GEMINI_API_KEY }: Settings): string | null {
  return GEMINI_API_KEY ? FREE_MODEL.name : null
}

/** Null when there is no key for the free model. */
export function chooseModel(settings: Settings, own: OwnModel | null): ChosenModel | null {
  if (own) return { model: ownModel(own), name: own.model }
  if (!settings.GEMINI_API_KEY) return null
  const google = createGoogle({ apiKey: settings.GEMINI_API_KEY })
  return { model: google(FREE_MODEL.id), name: FREE_MODEL.name }
}

/** Only known services. Letting a visitor choose the address could reach private systems. */
function ownModel({ provider, model, key }: OwnModel): LanguageModel {
  switch (provider) {
    case 'google':
      return createGoogle({ apiKey: key })(model)
    case 'openai':
      return createOpenAI({ apiKey: key })(model)
    case 'anthropic':
      return createAnthropic({ apiKey: key })(model)
    case 'openrouter':
      return createOpenRouter({ apiKey: key })(model)
  }
}
