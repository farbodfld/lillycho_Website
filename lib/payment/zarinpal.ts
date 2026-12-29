import 'server-only'
import { logError } from '@/lib/log'
import type { PaymentDriver } from './index'

/**
 * ZarinPal.
 *
 * Dark until `ZARINPAL_MERCHANT_ID` is set — see `activeDriverName()`, which
 * falls back to card-to-card rather than letting checkout fail.
 *
 * **Units.** ZarinPal works in ریال; this shop works in تومان. The ×10 happens
 * here, on the way out, and the ÷10 never happens at all because nothing else
 * reads ZarinPal's numbers. Verification re-sends the amount so the gateway
 * itself rejects a mismatch.
 */

const RIAL_PER_TOMAN = 10

/** A buyer is waiting on the page while we ask. */
const TIMEOUT_MS = 10_000

const host = () =>
  process.env.ZARINPAL_SANDBOX === 'true'
    ? 'https://sandbox.zarinpal.com'
    : 'https://payment.zarinpal.com'

/**
 * The codes that say something about this payment: the amount differs, it was
 * not paid, or there is no such payment. Every other error is about us or about
 * them — a wrong merchant id, a suspended terminal, too many requests — and must
 * not be read as "the buyer did not pay".
 * https://www.zarinpal.com/docs/paymentGateway/errorList
 */
const NOT_PAID = [-50, -51, -54, -55]

interface Reply {
  data?: { code?: number; authority?: string; ref_id?: number; card_pan?: string }
  errors?: { code?: number; message?: string }
}

/** Throws on a dropped connection, a timeout, a 5xx, or a reply that is not JSON. */
async function call(path: string, body: object): Promise<Reply> {
  const response = await fetch(`${host()}/pg/v4/payment/${path}.json`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ merchant_id: process.env.ZARINPAL_MERCHANT_ID, ...body }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store',
  })
  if (response.status >= 500) throw new Error(`ZarinPal answered ${response.status}.`)
  return (await response.json()) as Reply
}

const start: PaymentDriver['start'] = async (input) => {
  if (!process.env.ZARINPAL_MERCHANT_ID) throw new Error('ZARINPAL_MERCHANT_ID is not set.')

  const { data, errors } = await call('request', {
    amount: input.amountToman * RIAL_PER_TOMAN,
    currency: 'IRR',
    callback_url: input.callbackUrl,
    description: `سفارش ${input.orderNumber} — لی‌لی‌چو`,
  })
  if (data?.code !== 100 || !data.authority) {
    throw new Error(errors?.message ?? 'ZarinPal did not open a payment.')
  }
  return { authority: data.authority, redirectUrl: `${host()}/pg/StartPay/${data.authority}` }
}

const verify: PaymentDriver['verify'] = async (input) => {
  // Without credentials nobody has said no; the payment stays open.
  if (!process.env.ZARINPAL_MERCHANT_ID) return { status: 'unreachable' }

  let reply: Reply
  try {
    reply = await call('verify', {
      amount: input.amountToman * RIAL_PER_TOMAN,
      authority: input.authority,
    })
  } catch (cause) {
    await logError('zarinpal verify', cause)
    return { status: 'unreachable' }
  }

  // 100 = verified now. 101 = already verified, which happens when the buyer
  // reloads the callback; both mean the money is there.
  const { data, errors } = reply
  if (data?.code === 100 || data?.code === 101) {
    return {
      status: 'paid',
      refId: data.ref_id ? String(data.ref_id) : undefined,
      cardPan: data.card_pan,
    }
  }
  if (NOT_PAID.includes(Number(errors?.code))) {
    return { status: 'refused', message: errors?.message ?? 'پرداخت تأیید نشد.' }
  }
  await logError('zarinpal verify', new Error(`no usable answer, code ${errors?.code ?? 'none'}`))
  return { status: 'unreachable' }
}

export const zarinpal: PaymentDriver = { start, verify }
