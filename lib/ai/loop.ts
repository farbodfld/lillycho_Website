import 'server-only'
import { AI } from '@/lib/ai/limits'
import { askModel, type ChatMessage, type Trouble } from '@/lib/ai/model'
import type { Side } from '@/lib/ai/quota'
import type { Tool, Turn } from '@/lib/ai/tool'

export type Outcome = (
  | { ok: true; text: string }
  /** `empty`: the arguments of a tool were lost twice. */
  | { ok: false; why: Trouble | 'empty' }
) & {
  /** The tool calls and their results, for the messages that follow. */
  trace: ChatMessage[]
}

const CALLS_AT_ONCE = 8

/**
 * Lets the model use tools until it answers in words. Results go back as tool
 * messages, never as instructions.
 */
export async function runTools({ system, history, tools, turn, side }: {
  system: string
  history: ChatMessage[]
  tools: Tool[]
  turn: Turn
  side: Side
}): Promise<Outcome> {
  const until = Date.now() + AI.messageMs
  const trace: ChatMessage[] = []
  const definitions = tools.map(({ name, description, parameters }) => ({ name, description, parameters }))
  let lost = 0

  for (let call = 1; call <= AI.callsPerMessage; call++) {
    const reply = await askModel({
      messages: [{ role: 'system', content: system }, ...history, ...trace],
      tools: definitions,
      wordsOnly: call === AI.callsPerMessage,
      side,
      until,
    })
    if (!reply.ok) return { ok: false, why: reply.why, trace }
    if (reply.calls.length === 0) return reply.text ? { ok: true, text: reply.text, trace } : { ok: false, why: 'failed', trace }

    const calls = reply.calls.slice(0, CALLS_AT_ONCE)
    const answers: ChatMessage[] = []
    let lostNow = false
    for (const { id, name, arguments: raw } of calls) {
      const tool = tools.find((one) => one.name === name)
      const { result, empty } = tool ? await tool.run(raw, turn) : { result: { error: 'There is no such tool.' }, empty: undefined }
      if (empty) lostNow = true
      answers.push({ role: 'tool', callId: id, content: JSON.stringify(result) })
    }
    trace.push({ role: 'assistant', content: reply.text, calls }, ...answers)
    if (lostNow && ++lost === 2) return { ok: false, why: 'empty', trace }
  }
  return { ok: false, why: 'failed', trace }
}
