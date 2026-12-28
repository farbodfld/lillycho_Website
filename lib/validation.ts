import { z } from 'zod'
import { fail, type Failure } from '@/lib/result'

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

export const toLatinDigits = (value: string) =>
  value
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))

/** An Iranian mobile number, typed with any digits or as +98/0098, normalised to 09xxxxxxxxx. */
export const mobile = z
  .string('شماره موبایل لازمه.')
  .transform((v) => toLatinDigits(v).replace(/[\s\u200e\u200f\u202a-\u202e()-]/g, '').replace(/^(\+|00)98/, '0'))
  .refine((v) => /^09\d{9}$/.test(v), 'شماره موبایل باید با ۰۹ شروع بشه و ۱۱ رقم باشه.')

const PERSIAN = /[\u0600-\u06ff]/

/** The first message a person can read. Zod's own defaults are English. */
export function invalid(error: z.ZodError, fallback = 'ورودی نامعتبره.'): Failure {
  return fail(error.issues.map((issue) => issue.message).find((m) => PERSIAN.test(m)) ?? fallback)
}

/** One message per field, for forms that show them inline. */
export function invalidFields(error: z.ZodError): Failure {
  const fields: Record<string, string> = {}
  for (const issue of error.issues) {
    fields[String(issue.path[0] ?? 'form')] ??= PERSIAN.test(issue.message)
      ? issue.message
      : 'این مورد درست نیست.'
  }
  return fail('چند مورد هنوز کامل نیست.', fields)
}

/** A text field of a form; a file or a missing field reads as empty. */
export const textField = (formData: FormData, name: string) => {
  const value = formData.get(name)
  return typeof value === 'string' ? value : ''
}
