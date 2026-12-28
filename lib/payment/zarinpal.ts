import 'server-only'
import type { VerifyPaymentResult } from './index'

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

/** Opens a payment and says where to send the buyer. Throws if it cannot. */
export async function startZarinpal(input: { orderNumber: string; amountToman: number }) {
  if (!process.env.ZARINPAL_MERCHANT_ID) throw new Error('ZARINPAL_MERCHANT_ID is not set.')
  const base = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'

  const { data, errors } = await call('request', {
    amount: input.amountToman * RIAL_PER_TOMAN,
    callback_url: `${base}/api/payment/zarinpal/callback`,
    description: `سفارش ${input.orderNumber} — لی‌لی‌چو`,
  })
  if (data?.code !== 100 || !data.authority) {
    throw new Error(errors?.message ?? 'ZarinPal did not open a payment.')
  }
  return { authority: data.authority, redirectUrl: `${host()}/pg/StartPay/${data.authority}` }
}

export async function verifyZarinpal(input: {
  authority: string
  amountToman: number
}): Promise<VerifyPaymentResult> {
  // Without credentials nobody has said no; the payment stays open.
  if (!process.env.ZARINPAL_MERCHANT_ID) return { status: 'unreachable' }

  let reply: Reply
  try {
    reply = await call('verify', {
      amount: input.amountToman * RIAL_PER_TOMAN,
      authority: input.authority,
    })
  } catch (cause) {
    console.error('[zarinpal] verify did not get through', cause)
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
  // Only a numbered error is an answer about this payment.
  if (typeof errors?.code === 'number') {
    return { status: 'refused', message: errors.message ?? 'پرداخت تأیید نشد.' }
  }
  return { status: 'unreachable' }
}
