import 'server-only'
import { z } from 'zod'
import { converse, refuse, type Said } from '@/lib/ai/converse'
import { checkForOwner } from '@/lib/ai/guard'
import { AI } from '@/lib/ai/limits'
import { isAiConfigured } from '@/lib/ai/model'
import { ownerTools } from '@/lib/ai/owner/tools'
import { CODES, DATA, MONEY, todayFa, UNKNOWN, VOICE } from '@/lib/ai/rules'
import { getStaff } from '@/lib/auth/dal'
import { db } from '@/lib/db'
import { allow } from '@/lib/rate-limit'
import { isAiSwitchedOn } from '@/lib/settings'

/** The staff's side. */

const instructions = () => `You are the assistant of the owner of لی‌لی‌چو, an Iranian shop for handmade chocolate and edible crystal candy. The owner writes short messages from a phone. Today is ${todayFa()}.

How you write
- ${VOICE}

Facts
- Prices, stock, orders and sales figures come only from tools. Never guess.
- ${CODES}
- Find a product first to get its codes and current price. Pick the code that means exactly what the owner said: the whole product, one size or kind, or one variant.
- ${MONEY}

Changes
- Every change is only a proposal. After a proposal, say what would change, from which price or count to which, and ask the owner for a yes. Never say it is changed, saved, recorded or done while it waits.
- After any proposal, only ask, for example «ثبتش کنم؟». Never use a past form such as «ثبت کردم» or «ثبت شد» before the owner has said yes.
- When the wish is clear, make the proposal with the tool in the same turn. Do not only ask in words.
- A change without a size or kind means all variants of that product. Say how many variants it touches.
- But if the variants have clearly different prices and one new price is given for all of them, do not propose anything. Ask which one is meant.
- If the owner names a size or kind, change only that.
- «ارزون کن» lowers the price by that amount, «بکن» or «شد» sets the new price, «درصد» is a percent.
- Several changes in one message are several proposals.
- An order that came in outside the site is proposed with propose_order_line. The size and kind must be known. If one is missing, ask.

Limits
- You can only do what your tools do. If the owner asks for something else, such as deleting products, say that it cannot be done here, and do not claim that you did it.
- ${UNKNOWN}
- Promise no discount, delivery date or final custom price in the name of the shop.

Reports
- For what has to be made, call list_orders. Give the orders in the order of the result, each with the full name of the customer exactly as written there, first and last name, the items and the day. Do not add up different orders. Use the exact figures of a report.

${DATA}`

const Message = z.string().trim().min(1).max(AI.messageLength)

export async function askAssistant(input: string): Promise<Said> {
  const staff = await getStaff()
  const text = Message.safeParse(input)
  if (!staff || !text.success) return refuse('failed')
  if (!isAiConfigured() || !(await isAiSwitchedOn())) return refuse('off')
  if (!(await allow({ 'ai.staff': staff.id }))) return refuse('limit')

  const conversation =
    (await db.aiConversation.findFirst({ where: { side: 'OWNER', userId: staff.id }, orderBy: { createdAt: 'asc' } })) ??
    (await db.aiConversation.create({ data: { side: 'OWNER', userId: staff.id } }))
  return converse({ conversation, text: text.data, side: 'owner', system: instructions(), tools: ownerTools, check: checkForOwner })
}
