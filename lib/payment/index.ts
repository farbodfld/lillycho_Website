import 'server-only'
import type { PaymentProvider } from '@prisma/client'

/**
 * Payment, behind one interface.
 *
 * The brand takes card-to-card today and has an eNamad trust seal, so an online
 * gateway is available to them the moment they have a merchant id. The active
 * way of paying is chosen by an environment variable.
 *
 * Card-to-card has nothing to call: the buyer transfers, uploads a receipt, and
 * a person approves it. So only ZarinPal has a module (./zarinpal).
 *
 * Every amount crossing this boundary is in **تومان**. ZarinPal wants ریال, and
 * that multiplication happens inside its module and nowhere else.
 */

export type VerifyPaymentResult =
  | { status: 'paid'; refId?: string; cardPan?: string }
  /** The gateway answered, and the answer is no. */
  | { status: 'refused'; message: string }
  /** No usable answer. The buyer may well have paid: ask again later. */
  | { status: 'unreachable' }

export function activeDriverName(): 'card_to_card' | 'zarinpal' {
  const configured = process.env.PAYMENT_DRIVER === 'zarinpal' ? 'zarinpal' : 'card_to_card'
  // Falling back keeps the shop open rather than failing checkout outright when
  // the gateway is selected but not yet credentialed.
  if (configured === 'zarinpal' && !process.env.ZARINPAL_MERCHANT_ID) return 'card_to_card'
  return configured
}

export const activeProvider = (): PaymentProvider =>
  activeDriverName() === 'zarinpal' ? 'ZARINPAL' : 'CARD_TO_CARD'
