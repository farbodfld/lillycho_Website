/**
 * Builds the Persian order summary that a customer sends to WhatsApp or
 * Telegram. This message *is* the checkout — there is no payment gateway, and
 * the brand has always taken orders in a DM. The job here is to make that
 * message complete enough that no back-and-forth is needed to start.
 */

import { contact } from '@/data/site'
import { formatToman, toPersianDigits } from './format'
import type { ResolvedCartLine } from '@/context/CartContext'

export interface Contact {
  name: string
  phone: string
  instagram?: string
}

/** Cart checkout. */
export function buildCartSummary(lines: ResolvedCartLine[], subtotalToman: number, person: Contact) {
  const items = lines.map((line, i) => {
    const options = Object.entries(line.options ?? {})
      .map(([label, value]) => `${label}: ${value}`)
      .join('، ')
    return [
      `${toPersianDigits(i + 1)}. ${line.product.nameFa}`,
      `   تعداد: ${toPersianDigits(line.quantity)}`,
      options ? `   ${options}` : null,
      `   ${formatToman(line.lineTotalToman)}`,
    ]
      .filter(Boolean)
      .join('\n')
  })

  return [
    'سلام! می‌خوام این سفارش رو ثبت کنم 💜',
    '',
    ...items,
    '',
    `جمع کل: ${formatToman(subtotalToman)}`,
    '',
    `نام: ${person.name}`,
    `شماره تماس: ${person.phone}`,
    person.instagram ? `اینستاگرام: ${person.instagram}` : null,
    '',
    'می‌دونم که هزینه ارسال جداست و قبل از شروع تولید هماهنگ می‌کنیم.',
  ]
    .filter((line) => line !== null)
    .join('\n')
}

export interface CustomOrderDraft {
  occasion?: string
  productType?: string
  chocolateTypes?: string[]
  fillings?: string
  crystalFlavours?: string
  quantity?: string
  packaging?: string
  cardMessage?: string
  deliveryDate?: string
  city?: string
  shipping?: string
  budget?: string
  referenceNote?: string
  name?: string
  phone?: string
  instagram?: string
}

/** Every field the custom-order builder collects, in the order it asks for them. */
const CUSTOM_ORDER_FIELDS: { key: keyof CustomOrderDraft; label: string }[] = [
  { key: 'occasion', label: 'مناسبت' },
  { key: 'productType', label: 'نوع محصول' },
  { key: 'chocolateTypes', label: 'نوع شکلات' },
  { key: 'fillings', label: 'مغز و فیلینگ' },
  { key: 'crystalFlavours', label: 'طعم و رنگ کریستال' },
  { key: 'quantity', label: 'تعداد یا وزن تقریبی' },
  { key: 'packaging', label: 'بسته‌بندی' },
  { key: 'cardMessage', label: 'متن کارت' },
  { key: 'deliveryDate', label: 'تاریخ تحویل' },
  { key: 'city', label: 'شهر' },
  { key: 'shipping', label: 'روش ارسال' },
  { key: 'budget', label: 'بودجه تقریبی' },
  { key: 'referenceNote', label: 'نمونه یا توضیح بیشتر' },
]

export function buildCustomOrderSummary(draft: CustomOrderDraft): string {
  const details = CUSTOM_ORDER_FIELDS.flatMap(({ key, label }) => {
    const value = draft[key]
    const text = Array.isArray(value) ? value.join('، ') : value
    return text?.trim() ? [`${label}: ${text.trim()}`] : []
  })

  return [
    'سلام! می‌خوام یه سفارش اختصاصی ثبت کنم 💜',
    '',
    ...details,
    '',
    draft.name ? `نام: ${draft.name}` : null,
    draft.phone ? `شماره تماس: ${draft.phone}` : null,
    draft.instagram ? `اینستاگرام: ${draft.instagram}` : null,
    '',
    'می‌دونم سفارش اختصاصی حداقل ۴ تا ۵ روز کاری زمان می‌بره.',
  ]
    .filter((line) => line !== null)
    .join('\n')
}

/** Prefilled hand-off links. The text is identical on every channel. */
export function handoffLinks(summary: string) {
  const encoded = encodeURIComponent(summary)
  return {
    whatsapp: `https://wa.me/${contact.phoneIntl}?text=${encoded}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(contact.telegram.url)}&text=${encoded}`,
    instagram: contact.instagram.url,
  }
}
