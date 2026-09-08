/**
 * Jalali date helpers for the delivery-date step.
 *
 * The customer picks a date in the calendar they actually use. Conversion is
 * done by `jalaali-js`; everything here is about presenting it and enforcing
 * the brand's minimum lead time.
 */

import { jalaaliMonthLength, toGregorian as jalaaliToGregorian, toJalaali } from 'jalaali-js'
import { toPersianDigits } from './format'

export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const

/** Saturday first, as Iranian calendars are laid out. */
export const JALALI_WEEKDAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const

export interface JalaliDate {
  jy: number
  jm: number
  jd: number
}

export const toJalali = (date: Date): JalaliDate =>
  toJalaali(date.getFullYear(), date.getMonth() + 1, date.getDate())

export function toGregorian({ jy, jm, jd }: JalaliDate): Date {
  const { gy, gm, gd } = jalaaliToGregorian(jy, jm, jd)
  return new Date(gy, gm - 1, gd)
}

export const daysInJalaliMonth = (jy: number, jm: number) => jalaaliMonthLength(jy, jm)

/** Weekday column (0 = Saturday) for the first of a Jalali month. */
export function firstWeekdayOfMonth(jy: number, jm: number): number {
  const date = toGregorian({ jy, jm, jd: 1 })
  // JS weeks start on Sunday; Iranian weeks start on Saturday.
  return (date.getDay() + 1) % 7
}

export function addMonths({ jy, jm }: { jy: number; jm: number }, delta: number) {
  const total = jy * 12 + (jm - 1) + delta
  return { jy: Math.floor(total / 12), jm: (total % 12) + 1 }
}

export const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate())

/** The earliest date a bespoke order can be promised for. */
export function earliestDelivery(leadDays: number, from = new Date()): Date {
  const date = startOfDay(from)
  date.setDate(date.getDate() + leadDays)
  return date
}

export const formatJalali = ({ jy, jm, jd }: JalaliDate) =>
  `${toPersianDigits(jd)} ${JALALI_MONTHS[jm - 1]} ${toPersianDigits(jy)}`

export const sameDate = (a: JalaliDate, b: JalaliDate) =>
  a.jy === b.jy && a.jm === b.jm && a.jd === b.jd
