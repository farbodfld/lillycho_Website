import 'server-only'
import type { PaymentDriver } from './index'

/**
 * Card-to-card, which is how the brand already takes money.
 *
 * There is nothing to call: the buyer transfers to the card shown at checkout
 * and uploads a receipt, and an admin approves it. The order sits in
 * `PAYMENT_REVIEW` until then, which is honest about what has actually happened
 * — the money has been claimed, not confirmed.
 */
export const cardToCardDriver: PaymentDriver = {
  provider: 'CARD_TO_CARD',
  isManual: true,

  async start() {
    // Nothing has been paid yet. The receipt upload is what moves this to
    // AWAITING_REVIEW, so the admin queue never shows a review with no receipt.
    return { status: 'PENDING' as const }
  },

  async verify() {
    // Verification is a human looking at a receipt, in the admin panel.
    return { ok: false, message: 'این پرداخت با بررسی رسید تأیید می‌شه.' }
  },
}
