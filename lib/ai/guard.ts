import { contact } from '@/data/site'
import type { Turn } from '@/lib/ai/tool'
import { SAY } from '@/lib/ai/say'
import { toLatinDigits } from '@/lib/format'
import { normalise } from '@/lib/search'

/**
 * Checks around the model: what may be sent to it, and which of its sentences
 * may be shown. A sentence that fails is replaced by one of the site's own.
 */

const D = '[0-9۰-۹٠-٩]'

/** Phone and card numbers, e-mails and links never leave the shop. */
export const withoutContacts = (text: string) =>
  text
    .replace(/https?:\/\/\S+|\bwww\.\S+|\/order\/\S+/gi, '[لینک]')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[ایمیل]')
    .replace(new RegExp(`\\+?${D}(?:[\\s\\u200c().-]{0,2}${D}){9,}`, 'g'), '[شماره]')

const ALLERGY = /حساسیت|الرژ|سلیاک|گلوتن|لاکتوز|بادام زمینی دار|انافیلاکسی/
const SAFE = /امن|بی خطر|بیخطر|ضرر نداره|مشکلی نداره|میتونه بخوره|مناسبه|بدون (?:بادوم|بادام|مغز|شیر|تخم|فندق|پسته|گردو)|نداره/
const DENIES = /نمیتون|نمیدون|خبر ندار|اطلاع(?:ی)? ندار|مطمین نیست/
const PROMISES = [
  /(?:\d+ ?درصد|تخفیف) (?:\S+ ){0,3}(?:میدم|میدیم|دادم|دادیم|میکنم|میکنیم|گرفتی|اعمال)/,
  /قول میدم|قول میدیم|حتما (?:\S+ ){0,4}(?:میرسه|میرسونیم|اماده میشه|تحویل)/,
  /قیمت نهایی(?:ش)? (?:\S+ ){0,2}\d/,
]
const PAST = /(?:ثبت(?:ش|شون)?|انجام(?:ش)?|عوض(?:ش|شون)?|تغییر(?:ش|شون)?|اعمال(?:ش)?|اضافه(?:ش)?|به ?روز(?:ش)?|حذف(?:ش|شون)?|ذخیره(?:ش)?|کم(?:ش)?|زیاد(?:ش)?) (?:کردم|کردیم|دادم|دادیم|کرد|شد)(?= |$)/
const I_DID = /(?:ثبت|انجام|عوض|تغییر|اعمال|اضافه|حذف|ذخیره|کم|زیاد)(?:ش|شون)? (?:کردم|کردیم|دادم|دادیم)(?= |$)/
const PAST_OR_IS = new RegExp(`${PAST.source}|(?:ثبت|انجام|عوض|اعمال|حذف|ذخیره) (?:شده|شدن)`)
const IN_CART = /گذاشتم|اضافه کردم|اضافه شد|توی? سبدته|توی? سبدت هست/
const CHECKED_LATER = /کارگاه|بررسی|تایید|خبرت/

/** Half-spaces and spaces are the same here: «می‌دم» and «می دم» read «میدم». */
const plain = (text: string) => normalise(text).replace(/(^| )(ن?می) (?=\p{L})/gu, '$1$2')

export const saysDone = (text: string, somethingWaits: boolean, reported = false) =>
  (somethingWaits ? PAST_OR_IS : reported ? I_DID : PAST).test(plain(text))
export const isAboutAllergy = (text: string) => ALLERGY.test(plain(text))

function promises(text: string) {
  const words = plain(text)
  return PROMISES.some((pattern) => pattern.test(words))
}

/** Every number in a text. «۷۵۵ هزار» and «۱ میلیون و ۳۰۰ هزار» are read as one amount. */
export const amounts = (text: string) =>
  (
    toLatinDigits(text)
      .replace(/(\d)[,٬،](?=\d{3})/g, '$1')
      .replace(/(\d+(?:[./]\d+)?)\s*میلیون(?:\s*و\s*(\d+)\s*هزار)?/g, (_, millions: string, thousands?: string) =>
        String(Math.round(Number(millions.replace('/', '.')) * 1_000_000 + Number(thousands ?? 0) * 1000)),
      )
      .replace(/(\d+)\s*هزار/g, (_, thousands: string) => String(Number(thousands) * 1000))
      .match(/\d+(?:\.\d+)?/g) ?? []
  ).map(Number)

/** Amounts in an answer that neither a tool nor the person had named. */
export function strangeAmounts(answer: string, sources: string[]): number[] {
  const known = new Set(sources.flatMap(amounts))
  // «۲۷۵ تومن» is 275,000, and «یک و سیصد» was turned into a number by a tool.
  for (const number of [...known]) known.add(number * 1000)
  const phone = Number(contact.phoneRaw)
  // Between 1300 and 1500 it is a year.
  return amounts(answer).filter((n) => n >= 1000 && !(n >= 1300 && n < 1500) && n !== phone && !known.has(n))
}

export interface Check {
  answer: string
  /** What the person wrote now. */
  asked: string
  /** Everything they wrote, and every tool result: the only places a number may come from. */
  said: string[]
  results: string[]
  turn: Turn
}

export function checkForCustomer({ answer, asked, said, results, turn }: Check): string {
  const words = plain(answer)
  if (isAboutAllergy(asked) || isAboutAllergy(answer)) {
    const honest = DENIES.test(words) && toLatinDigits(answer).includes(contact.phoneRaw) && !SAFE.test(words.replace(DENIES, ''))
    return honest ? answer : SAY.allergy
  }
  if (promises(answer)) return SAY.noPromise
  if (turn.draft && !CHECKED_LATER.test(words)) return SAY.draft
  if (IN_CART.test(words) && !turn.cartChanged && !turn.draft) return SAY.notInCart
  if (strangeAmounts(answer, [...said, ...results]).length) return SAY.unsure
  return answer
}

export function checkForOwner({ answer, said, results, turn }: Check): string {
  const waits = turn.proposals.length > 0
  if (saysDone(answer, waits, turn.reported)) return waits ? SAY.waits : SAY.nothingDone
  if (strangeAmounts(answer, [...said, ...results]).length) return waits ? SAY.waits : SAY.unsure
  return answer
}
