/**
 * The Persian summary of a custom order that its buyer can send to WhatsApp or
 * Telegram, and the links that open them with a message already written.
 */

import { contact } from '@/data/site'
import { formatDays, type DayRange } from '@/lib/format'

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

export function buildCustomOrderSummary(draft: CustomOrderDraft, days: DayRange): string {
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
    `می‌دونم سفارش اختصاصی حداقل ${formatDays(days)} زمان می‌بره.`,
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
