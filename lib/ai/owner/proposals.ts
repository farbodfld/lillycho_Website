import 'server-only'
import type { AiProposal, Prisma } from '@prisma/client'
import { Refused, type AdminActionState, type Staff } from '@/lib/admin/attempt'
import { changeVariants, type VariantChange } from '@/lib/admin/variants'
import { AI } from '@/lib/ai/limits'
import { getStaff } from '@/lib/auth/dal'
import { db } from '@/lib/db'

/**
 * Changes the assistant prepared. The assistant can only write them down;
 * `decideProposal`, called by a person's tap, is what runs one.
 */

export type ProposalKind = 'price' | 'stock' | 'order' | 'ingredient'
type Values = Record<string, number>
const json = (value: unknown) => value as Prisma.InputJsonObject

export async function propose(
  staff: Staff,
  conversationId: string,
  { kind, content, before, after }: { kind: ProposalKind; content: object; before?: Values; after?: Values },
): Promise<AiProposal> {
  return db.aiProposal.create({
    data: {
      conversationId,
      kind,
      content: json(content),
      ...(before ? { before: json(before) } : {}),
      ...(after ? { after: json(after) } : {}),
      expiresAt: new Date(Date.now() + AI.proposalMs),
      createdById: staff.id,
    },
  })
}

const NOT_STAFF = 'برای این کار باید وارد پنل بشی.'
const ANSWERED = 'این مورد قبلاً جواب گرفته یا دیگه معتبر نیست.'
const MOVED_ON = 'از وقتی این پیشنهاد ساخته شد، قیمت یا موجودی عوض شده. چیزی تغییر نکرد؛ دوباره بگو.'
const NOT_YET = 'این کار هنوز از اینجا انجام نمی‌شه.'

const FIELD = { price: 'priceToman', stock: 'stock' } as const

/** «بله» or «نه». Who is asking is read from the session. */
export async function decideProposal(id: string, yes: boolean): Promise<AdminActionState> {
  const staff = await getStaff()
  if (!staff) return { error: NOT_STAFF }

  const proposal = await db.aiProposal.findUnique({ where: { id } })
  if (!proposal) return { error: ANSWERED }
  const answered = (status: 'DONE' | 'DECLINED') => ({ status, decidedById: staff.id, decidedByName: staff.name, decidedAt: new Date() })
  const open = { id, status: 'WAITING' as const }

  if (!yes) {
    const { count } = await db.aiProposal.updateMany({ where: open, data: answered('DECLINED') })
    return count === 1 ? { ok: 'انجام ندادم.' } : { error: ANSWERED }
  }
  if (proposal.kind !== 'price' && proposal.kind !== 'stock') return { error: NOT_YET }
  if (proposal.status === 'WAITING' && proposal.expiresAt <= new Date()) {
    await db.aiProposal.updateMany({ where: open, data: { status: 'STALE' } })
    return { error: ANSWERED }
  }

  const field = FIELD[proposal.kind]
  const before = proposal.before as Values
  const changes = Object.entries(proposal.after as Values).map(
    ([variantId, value]): VariantChange => ({ variantId, to: { [field]: value }, only: { [field]: before[variantId] } }),
  )
  const result = await changeVariants(staff, changes, {
    changedMeanwhile: MOVED_ON,
    // In the same transaction, so two taps cannot both get through.
    first: async (tx) => {
      const { count } = await tx.aiProposal.updateMany({ where: open, data: answered('DONE') })
      if (count !== 1) throw new Refused(ANSWERED)
    },
  })
  if (result.error && result.error !== ANSWERED) await db.aiProposal.updateMany({ where: open, data: { status: 'STALE' } })
  return result.ok ? { ok: 'انجام شد.' } : result
}
