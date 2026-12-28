/**
 * What every customer-facing Server Action returns.
 *
 * An action that throws reaches the browser as "Minified React error #441":
 * Next.js hides server error messages in production. So a refusal is a value
 * with a Persian message, and only a real fault is an exception — which
 * `guarded` turns into a message as well.
 */
export type Result<T = null> =
  | { ok: true; data: T }
  | { ok: false; message: string; fieldErrors?: Record<string, string> }

export type Failure = Extract<Result, { ok: false }>

export const ok = <T>(data: T): Result<T> => ({ ok: true, data })

export const fail = (message: string, fieldErrors?: Record<string, string>): Failure =>
  fieldErrors ? { ok: false, message, fieldErrors } : { ok: false, message }

export const GENERIC_ERROR = 'یه چیزی درست پیش نرفت. یک بار دیگه امتحان کن.'
export const TOO_MANY = 'تعداد درخواست‌ها زیاد شد. چند دقیقه دیگه دوباره امتحان کن.'
