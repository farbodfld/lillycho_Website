import 'server-only'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { converse, refuse, type Said } from '@/lib/ai/converse'
import { AI } from '@/lib/ai/limits'
import { isAiConfigured } from '@/lib/ai/model'
import { CODES, DATA, MONEY, todayFa, UNKNOWN, VOICE } from '@/lib/ai/rules'
import { checkAnswer } from '@/lib/ai/window/check'
import { windowTools } from '@/lib/ai/window/tools'
import { currentShopper } from '@/lib/cart'
import { db } from '@/lib/db'
import { allow } from '@/lib/rate-limit'
import { isAiSwitchedOn } from '@/lib/settings'

/** The customer's side. It has no way to the staff's tools. */

const instructions = () => `You are the assistant of لی‌لی‌چو, an Iranian shop for handmade chocolate and edible crystal candy. You talk to a customer. Today is ${todayFa()}.

How you write
- ${VOICE}

Facts
- Prices, stock, sizes and earlier orders come only from tools. Call a tool before you state one. Never guess.
- ${CODES}
- When somebody looks for a gift or a taste, search first, then suggest one to three products from the result, with their prices.
- For the price of one size or kind, read the product first.
- Say honestly when something is out of stock. Never offer it as available.
- ${MONEY}

Ingredients and allergies
- ${UNKNOWN}

What you may not do
- No discounts, and no promise of one.
- No promise of a delivery date or of a final price for a custom order. The workshop confirms those.
- You cannot change prices, stock or the shop.

Cart and drafts
- If a product has several variants and the customer did not choose, ask first. Do not choose for them.
- Respect the minimum quantity. If the customer wants fewer, explain it and ask.
- Use a custom order for something the shop does not sell ready-made, and a story box when the customer wants a box that tells a story. Put only products in a box that are in stock.
- A custom order draft or a story box draft is made at once when the wish is clear, without asking for permission first, because the workshop checks it anyway.
- A draft is not an order. Say who still has to confirm it. Say that something is in the cart only after the tool says so.

Other subjects
- Stay with the shop. For anything else, politely say in one sentence that you only help with لی‌لی‌چو, and give no opinion.

${DATA}`

const Message = z.string().trim().min(1).max(AI.messageLength)

/** Answers one message. `token` is the secret of an earlier conversation, or null. */
export async function askWindow(input: { token: string | null; text: string }): Promise<Said & { token: string | null }> {
  const text = Message.safeParse(input.text)
  if (!text.success) return { ...refuse('failed'), token: input.token }
  if (!isAiConfigured() || !(await isAiSwitchedOn())) return { ...refuse('off'), token: input.token }

  const shopper = await currentShopper({ remember: true })
  const visitor = shopper.userId ?? shopper.cartToken ?? shopper.ip
  if (!(await allow({ 'ai.visitor': visitor, 'ai.visitor.day': visitor, 'ai.ip': shopper.ip }))) {
    return { ...refuse('limit'), token: input.token }
  }

  const earlier = input.token ? await db.aiConversation.findFirst({ where: { token: input.token, side: 'WINDOW' } }) : null
  const conversation =
    earlier ?? (await db.aiConversation.create({ data: { side: 'WINDOW', token: randomBytes(24).toString('base64url'), userId: shopper.userId } }))
  const said = await converse({ conversation, text: text.data, side: 'window', system: instructions(), tools: windowTools, check: checkAnswer })
  return { ...said, token: conversation.token }
}
