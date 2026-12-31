import 'server-only'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { AI } from '@/lib/ai/limits'
import { pauseQuota, takeRequest, type Side } from '@/lib/ai/quota'
import { logError } from '@/lib/log'

/**
 * The connection to the language model: one address in the OpenAI chat format,
 * named by three environment variables. If one is missing the AI is off, and
 * the shop works as it does without it.
 *
 * What was asked and answered is never logged, only how a request failed.
 */

export interface ToolCall {
  id: string
  name: string
  /** JSON as the model wrote it. */
  arguments: string
}

export type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string; calls?: ToolCall[] }
  | { role: 'tool'; callId: string; content: string }

export interface ToolDefinition {
  name: string
  description: string
  parameters: object
}

/** Why there is no answer. `busy`: this minute is full. `quota`: the day is. */
export type Trouble = 'off' | 'busy' | 'quota' | 'slow' | 'failed'
export type Reply =
  | { ok: true; text: string; calls: ToolCall[]; ms: number }
  | { ok: false; why: Trouble; /** For staff: a status or a kind of error, never content. */ detail: string }

type Env = Record<string, string | undefined>
export interface AiConfig {
  url: string
  host: string
  key: string
  model: string
}

const LOCAL = ['localhost', '127.0.0.1']
/** Hosts whose free models are marked in the name. Anything else there costs money. */
const FREE_BY_NAME = ['console.paasta.cloud', 'openrouter.ai']

/** The connection, or what is wrong with it. */
export function aiConfig(env: Env = process.env): AiConfig | { problem: 'missing' | 'address' | 'paid' } {
  const [base, key, model] = [env.AI_BASE_URL, env.AI_API_KEY, env.AI_MODEL].map((value) => value?.trim())
  if (!base || !key || !model) return { problem: 'missing' }
  if (!URL.canParse(base)) return { problem: 'address' }
  const { protocol, hostname } = new URL(base)
  if (protocol !== 'https:' && !LOCAL.includes(hostname)) return { problem: 'address' }
  if (FREE_BY_NAME.includes(hostname) && !model.endsWith(':free')) return { problem: 'paid' }
  return { url: `${base.replace(/\/+$/, '')}/chat/completions`, host: hostname, key, model }
}

export const isAiConfigured = () => !('problem' in aiConfig())

const Answer = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z
            .array(z.object({ id: z.string().nullish(), function: z.object({ name: z.string(), arguments: z.string().nullish() }) }))
            .nullish(),
        }),
      }),
    )
    .min(1),
})
const Refusal = z.object({ error: z.object({ code: z.string().nullish(), type: z.string().nullish() }) })

/** The host sometimes leaves an empty "thinking" marker in the text. */
export const withoutMarker = (text: string) =>
  text.replace(/<\|?channel\|?>\s*thought\s*(?:<\|?channel\|?>)?/g, '').trim()

const wire = (message: ChatMessage) => {
  if (message.role === 'tool') return { role: 'tool', tool_call_id: message.callId, content: message.content }
  if (message.role !== 'assistant') return message
  return {
    role: 'assistant',
    content: message.content || null,
    ...(message.calls?.length
      ? { tool_calls: message.calls.map(({ id, name, arguments: args }) => ({ id, type: 'function', function: { name, arguments: args } })) }
      : {}),
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export interface Question {
  messages: ChatMessage[]
  tools?: ToolDefinition[]
  /** The last request of a message has to end in words. */
  wordsOnly?: boolean
  side: Side
  /** The moment by which there has to be an answer. */
  until: number
  tokens?: number
}

export async function askModel({ messages, tools = [], wordsOnly, side, until, tokens = AI.answerTokens }: Question): Promise<Reply> {
  const config = aiConfig()
  if ('problem' in config) return { ok: false, why: 'off', detail: config.problem }

  const body = JSON.stringify({
    model: config.model,
    temperature: 0.3,
    max_tokens: tokens,
    messages: messages.map(wire),
    ...(tools.length ? { tools: tools.map((tool) => ({ type: 'function', function: tool })) } : {}),
    ...(tools.length && wordsOnly ? { tool_choice: 'none' } : {}),
  })

  for (let attempt = 0; ; attempt++) {
    const full = await takeRequest(side)
    if (full) return { ok: false, why: full, detail: `own limit: ${full}` }
    const left = Math.min(AI.callMs, until - Date.now())
    if (left < 1000) return { ok: false, why: 'slow', detail: 'no time left' }

    const from = Date.now()
    let response: Response
    let text: string
    try {
      response = await fetch(config.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${config.key}` },
        body,
        // The key goes to the address that was set, and nowhere else.
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(left),
      })
      text = await response.text()
    } catch (cause) {
      const slow = cause instanceof Error && cause.name === 'TimeoutError'
      const code = cause instanceof Error && cause.cause instanceof Error && 'code' in cause.cause ? String(cause.cause.code) : ''
      const detail = slow ? 'timeout' : code || 'network'
      await logError('ai connection', new Error(detail))
      return { ok: false, why: slow ? 'slow' : 'failed', detail }
    }

    if (response.ok) {
      const parsed = Answer.safeParse(parseJson(text))
      if (!parsed.success) {
        await logError('ai connection', new Error('unreadable answer'))
        return { ok: false, why: 'failed', detail: 'unreadable answer' }
      }
      const { content, tool_calls } = parsed.data.choices[0].message
      return {
        ok: true,
        text: withoutMarker(content ?? ''),
        calls: (tool_calls ?? []).map((call) => ({
          id: call.id || randomUUID(),
          name: call.function.name,
          arguments: call.function.arguments ?? '',
        })),
        ms: Date.now() - from,
      }
    }

    const refusal = Refusal.safeParse(parseJson(text))
    const reason = refusal.success ? `${refusal.data.error.code ?? refusal.data.error.type ?? ''}` : ''
    const detail = `HTTP ${response.status}${/^[\w.-]{1,60}$/.test(reason) ? ` ${reason}` : ''}`
    if (response.status === 429 && /budget|quota|daily/i.test(reason)) {
      await pauseQuota()
      return { ok: false, why: 'quota', detail }
    }
    const again = attempt === 0 && (response.status === 429 || response.status === 503)
    const wait = Math.max(1, Number(response.headers.get('retry-after')) || 2) * 1000
    if (!again || wait > AI.retryWaitMs || Date.now() + wait > until) {
      const crowded = response.status === 429 || response.status === 503
      if (!crowded) await logError('ai connection', new Error(detail))
      return { ok: false, why: crowded ? 'busy' : 'failed', detail }
    }
    await pause(wait)
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
