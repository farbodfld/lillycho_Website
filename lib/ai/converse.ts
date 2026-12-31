import 'server-only'
import type { AiConversation, Prisma } from '@prisma/client'
import { Codes } from '@/lib/ai/codes'
import { withoutContacts, type Check } from '@/lib/ai/guard'
import { AI } from '@/lib/ai/limits'
import { runTools } from '@/lib/ai/loop'
import type { ChatMessage } from '@/lib/ai/model'
import type { Side } from '@/lib/ai/quota'
import { TROUBLE } from '@/lib/ai/say'
import type { Tool, Turn } from '@/lib/ai/tool'
import { db } from '@/lib/db'

/** One message and its answer, the same way for both sides. */

export interface Said {
  ok: boolean
  /** Checked, and safe to show. */
  text: string
  why?: keyof typeof TROUBLE
  proposals: string[]
  draft: Turn['draft']
  cartChanged: boolean
  products: string[]
}

export const refuse = (why: keyof typeof TROUBLE): Said => ({ ok: false, why, text: TROUBLE[why], proposals: [], draft: null, cartChanged: false, products: [] })

interface Kept {
  trace?: ChatMessage[]
}

/** With the tool results of the last answers, so that «ارزون‌تر» has something to go by. */
const WITH_RESULTS = 2

async function readHistory(conversationId: string): Promise<ChatMessage[]> {
  const rows = await db.aiMessage.findMany({ where: { conversationId }, orderBy: { createdAt: 'desc' }, take: AI.history })
  let answers = 0
  const messages = rows
    .map((row): ChatMessage[] => {
      if (row.role === 'USER') return [{ role: 'user', content: withoutContacts(row.text) }]
      const trace = ++answers <= WITH_RESULTS ? ((row.data as Kept | null)?.trace ?? []) : []
      return [...trace, { role: 'assistant', content: row.text }]
    })
    .reverse()
  const first = messages.findIndex(([message]) => message.role === 'user')
  return messages.slice(Math.max(0, first)).flat()
}

export async function converse({ conversation, text, side, system, tools, check }: {
  conversation: Pick<AiConversation, 'id' | 'codes'>
  text: string
  side: Side
  system: string
  tools: Tool[]
  check: (check: Check) => string | Promise<string>
}): Promise<Said> {
  const { id } = conversation
  // One message at a time: a double tap must not run twice.
  const now = Date.now()
  const { count } = await db.aiConversation.updateMany({
    where: { id, OR: [{ busyUntil: null }, { busyUntil: { lt: new Date(now) } }] },
    data: { busyUntil: new Date(now + AI.messageMs + 15_000) },
  })
  if (count !== 1) return refuse('waiting')

  const { codes: saved } = await db.aiConversation.findUniqueOrThrow({ where: { id }, select: { codes: true } })
  const turn: Turn = { conversationId: id, codes: new Codes(saved), proposals: [], draft: null, cartChanged: false, budget: null, reported: false, products: [] }
  try {
    await db.aiMessage.create({ data: { conversationId: id, role: 'USER', text } })
    const history = await readHistory(id)
    const outcome = await runTools({ system, history, tools, turn, side })

    const wrote = (role: 'user' | 'tool') => [...history, ...outcome.trace].flatMap((message) => (message.role === role ? [message.content] : []))
    const shown = outcome.ok ? await check({ answer: outcome.text, asked: text, said: wrote('user'), results: wrote('tool'), turn }) : TROUBLE[outcome.why]
    const { proposals, draft, cartChanged, products } = turn
    const data = { trace: outcome.trace, proposals, draft, cartChanged, products } as unknown as Prisma.InputJsonObject
    await db.aiMessage.create({ data: { conversationId: id, role: 'ASSISTANT', text: shown, data } })
    return { ok: outcome.ok, ...(outcome.ok ? {} : { why: outcome.why }), text: shown, proposals, draft, cartChanged, products }
  } finally {
    await db.aiConversation.updateMany({
      where: { id },
      data: { busyUntil: null, codes: turn.codes.toJSON() as unknown as Prisma.InputJsonObject },
    })
  }
}
