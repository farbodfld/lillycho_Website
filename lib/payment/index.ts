import 'server-only'
import type { PaymentProvider } from '@prisma/client'

/**
 * Payment, behind one interface.
 *
 * The brand takes card-to-card today and has an eNamad trust seal, so an online
 * gateway is available to them the moment they have a merchant id. Rather than
 * build one and migrate later, both live behind `PaymentDriver` and the active
 * one is chosen by an environment variable.
 *
 * Every amount crossing this boundary is in **تومان**. ZarinPal wants ریال, and
 * that multiplication happens inside its driver and nowhere else — a factor of
 * ten in the wrong direction is the classic bug in Iranian checkouts.
 */

export interface StartPaymentResult {
  /** Where to send the buyer next, if the provider owns the next step. */
  redirectUrl?: string
  /** What the order's payment row should say after starting. */
  status: 'PENDING' | 'AWAITING_REVIEW'
  authority?: string
}

export interface VerifyPaymentResult {
  ok: boolean
  refId?: string
  cardPan?: string
  message?: string
}

export interface PaymentDriver {
  readonly provider: PaymentProvider
  /** True when the buyer finishes on our own pages rather than a bank's. */
  readonly isManual: boolean
  start(input: { orderId: string; orderNumber: string; amountToman: number }): Promise<StartPaymentResult>
  verify(input: { authority: string; amountToman: number }): Promise<VerifyPaymentResult>
}

export function activeDriverName(): 'card_to_card' | 'zarinpal' {
  const configured = process.env.PAYMENT_DRIVER === 'zarinpal' ? 'zarinpal' : 'card_to_card'
  // Falling back keeps the shop open rather than failing checkout outright when
  // the gateway is selected but not yet credentialed.
  if (configured === 'zarinpal' && !process.env.ZARINPAL_MERCHANT_ID) return 'card_to_card'
  return configured
}

export async function getPaymentDriver(): Promise<PaymentDriver> {
  if (activeDriverName() === 'zarinpal') {
    const { zarinpalDriver } = await import('./zarinpal')
    return zarinpalDriver
  }
  const { cardToCardDriver } = await import('./card-to-card')
  return cardToCardDriver
}
