import 'server-only'
import type { PaymentProvider } from '@prisma/client'
import { isDemo } from '@/lib/app-env'
import { mockBank } from './mock'
import { zarinpal } from './zarinpal'

/**
 * Payment, behind one interface.
 *
 * The active way of paying is chosen by `PAYMENT_DRIVER`. Card-to-card has
 * nothing to call: the buyer transfers, uploads a receipt, and a person approves
 * it. The other two open a page and are asked afterwards whether money arrived,
 * so each is a `PaymentDriver`, and everything around them — the callback,
 * verifying, retrying, expiry — is the same code for both.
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

export interface PaymentDriver {
  /** Opens a payment and says where to send the buyer. Throws if it cannot. */
  start(input: {
    orderNumber: string
    amountToman: number
    callbackUrl: string
  }): Promise<{ authority: string; redirectUrl: string }>
  /** Whether the money is there. Never throws, and is safe to repeat. */
  verify(input: { authority: string; amountToman: number }): Promise<VerifyPaymentResult>
}

const DRIVERS = { ZARINPAL: zarinpal, MOCK: mockBank } satisfies Partial<
  Record<PaymentProvider, PaymentDriver>
>
export type GatewayProvider = keyof typeof DRIVERS
export const GATEWAYS = Object.keys(DRIVERS) as GatewayProvider[]
export const isGateway = (provider: PaymentProvider): provider is GatewayProvider =>
  provider in DRIVERS

/** By the provider a payment was made with, not by the one active today. */
export function driverOf(provider: PaymentProvider): PaymentDriver {
  if (!isGateway(provider)) throw new Error(`${provider} has no gateway to ask.`)
  return DRIVERS[provider]
}

export type DriverName = 'card_to_card' | 'zarinpal' | 'mock'

export function activeDriverName(): DriverName {
  const configured = process.env.PAYMENT_DRIVER
  // Falling back keeps the shop open rather than failing checkout outright when
  // the gateway is selected but not yet credentialed.
  if (configured === 'zarinpal' && process.env.ZARINPAL_MERCHANT_ID) return 'zarinpal'
  if (configured === 'mock' && isDemo()) return 'mock'
  return 'card_to_card'
}

const PROVIDERS = {
  card_to_card: 'CARD_TO_CARD',
  zarinpal: 'ZARINPAL',
  mock: 'MOCK',
} as const satisfies Record<DriverName, PaymentProvider>

export const activeProvider = () => PROVIDERS[activeDriverName()]
