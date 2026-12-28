import 'server-only'
import type { PaymentDriver, StartPaymentResult, VerifyPaymentResult } from './index'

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

function endpoints() {
  const sandbox = process.env.ZARINPAL_SANDBOX === 'true'
  const host = sandbox ? 'https://sandbox.zarinpal.com' : 'https://payment.zarinpal.com'
  return {
    request: `${host}/pg/v4/payment/request.json`,
    verify: `${host}/pg/v4/payment/verify.json`,
    startPay: (authority: string) => `${host}/pg/StartPay/${authority}`,
  }
}

export const zarinpalDriver: PaymentDriver = {
  provider: 'ZARINPAL',
  isManual: false,

  async start({ orderNumber, amountToman }): Promise<StartPaymentResult> {
    const merchantId = process.env.ZARINPAL_MERCHANT_ID
    if (!merchantId) throw new Error('ZARINPAL_MERCHANT_ID is not set.')

    const base = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000'
    const api = endpoints()

    const response = await fetch(api.request, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: amountToman * RIAL_PER_TOMAN,
        callback_url: `${base}/api/payment/zarinpal/callback`,
        description: `سفارش ${orderNumber} — لی‌لی‌چو`,
      }),
    })

    const body = (await response.json()) as {
      data?: { code?: number; authority?: string }
      errors?: { message?: string }
    }

    const authority = body.data?.authority
    if (body.data?.code !== 100 || !authority) {
      throw new Error(body.errors?.message ?? 'درگاه پرداخت پاسخ نداد.')
    }

    return { status: 'PENDING', authority, redirectUrl: api.startPay(authority) }
  },

  async verify({ authority, amountToman }): Promise<VerifyPaymentResult> {
    const merchantId = process.env.ZARINPAL_MERCHANT_ID
    if (!merchantId) return { ok: false, message: 'درگاه پرداخت پیکربندی نشده.' }

    const response = await fetch(endpoints().verify, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: amountToman * RIAL_PER_TOMAN,
        authority,
      }),
    })

    const body = (await response.json()) as {
      data?: { code?: number; ref_id?: number; card_pan?: string }
      errors?: { message?: string }
    }

    // 100 = verified now. 101 = already verified, which happens when the buyer
    // reloads the callback; both mean the money is there.
    const code = body.data?.code
    if (code === 100 || code === 101) {
      return {
        ok: true,
        refId: body.data?.ref_id ? String(body.data.ref_id) : undefined,
        cardPan: body.data?.card_pan,
      }
    }

    return { ok: false, message: body.errors?.message ?? 'پرداخت تأیید نشد.' }
  },
}
