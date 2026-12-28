import 'server-only'
import { randomBytes } from 'node:crypto'
import { db } from '@/lib/db'
import { isDemo } from '@/lib/app-env'
import type { PaymentDriver } from './index'

/**
 * A pretend bank for the demo.
 *
 * It keeps its own small record of each payment, as a real bank would, and the
 * shop only learns what `verify` tells it. Whoever is trying the demo decides on
 * /mock-gateway what the bank did.
 *
 * Outside the demo it never opens and never confirms anything, even for a
 * payment left over from one.
 */

/** How long the bank stays silent after «درگاه جواب نده». */
export const SILENCE_MS = 2 * 60 * 1000

export const mockBank: PaymentDriver = {
  async start({ amountToman }) {
    if (!isDemo()) throw new Error('The mock gateway only opens with APP_ENV=demo.')
    const authority = `TEST-${randomBytes(18).toString('base64url')}`
    await db.mockBankPayment.create({ data: { authority, amountToman } })
    return {
      authority,
      redirectUrl: `${process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'}/mock-gateway/${authority}`,
    }
  },

  async verify({ authority, amountToman }) {
    const refused = { status: 'refused', message: 'پرداخت آزمایشی انجام نشد.' } as const
    if (!isDemo()) return refused
    const record = await db.mockBankPayment.findUnique({ where: { authority } })
    if (record?.silentUntil && record.silentUntil > new Date()) return { status: 'unreachable' }
    if (!record?.paid || record.amountToman !== amountToman) return refused
    return { status: 'paid', refId: `TEST-${authority.slice(-6)}` }
  },
}
