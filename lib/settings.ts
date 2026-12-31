import 'server-only'
import { z } from 'zod'
import { db } from '@/lib/db'
import { mobile } from '@/lib/validation'

/**
 * What the brand changes in the panel without a deploy. Every setting has a
 * starting value, so a missing or damaged row never breaks a page.
 */

export const LIST_HEADING_KEY = 'home.list_heading'
export const ORDER_DAYS_KEY = 'order.days'
export const GIFT_CARD_KEY = 'order.gift_card'
export const OWNER_PHONES_KEY = 'owner.phones'
export const BANK_CARD_KEY = 'payment.card_to_card'
export const AI_SWITCH_KEY = 'ai.switch'
export const AI_CHECK_KEY = 'ai.last_check'

const Days = z
  .object({ min: z.number().int().min(0).max(60), max: z.number().int().min(1).max(60) })
  .refine((days) => days.min <= days.max)

/** How long orders take. Every page that names a number of days reads it here. */
export const OrderDays = z.object({ ready: Days, custom: Days })
export type OrderDays = z.infer<typeof OrderDays>

/** Where the shop writes to its owner, once text messages can be sent. */
export const OwnerPhones = z.array(mobile).max(5, 'حداکثر ۵ شماره.')

const SETTINGS = {
  [LIST_HEADING_KEY]: z.string().min(1).catch('پیشنهادهای لی‌لی‌چو'),
  [ORDER_DAYS_KEY]: OrderDays.catch({ ready: { min: 3, max: 4 }, custom: { min: 4, max: 5 } }),
  /** What a gift card adds to an order. 0: free. */
  [GIFT_CARD_KEY]: z.object({ priceToman: z.number().int().min(0) }).catch({ priceToman: 0 }),
  [OWNER_PHONES_KEY]: OwnerPhones.catch([]),
  /** The owner's switch. The connection itself is set in the environment. */
  [AI_SWITCH_KEY]: z.object({ on: z.boolean() }).catch({ on: true }),
  /** What the test button last found. */
  [AI_CHECK_KEY]: z
    .object({ at: z.iso.datetime(), ok: z.boolean(), ms: z.number(), reason: z.string() })
    .nullable()
    .catch(null),
  [BANK_CARD_KEY]: z
    .object({
      cardNumber: z.string().catch(''),
      cardHolder: z.string().catch(''),
      bankNameFa: z.string().catch(''),
      noteFa: z.string().catch(''),
    })
    .catch({ cardNumber: '', cardHolder: '', bankNameFa: '', noteFa: '' }),
} as const
type Key = keyof typeof SETTINGS
type Value<K extends Key> = z.infer<(typeof SETTINGS)[K]>

async function read<K extends Key>(key: K): Promise<Value<K>> {
  const row = await db.setting.findUnique({ where: { key } })
  return SETTINGS[key].parse(row?.value) as Value<K>
}

/** The heading of the chosen products on the home page. */
export const getListHeading = () => read(LIST_HEADING_KEY)
export const getOrderDays = () => read(ORDER_DAYS_KEY)
export const getGiftCardPrice = async () => (await read(GIFT_CARD_KEY)).priceToman
export const getOwnerPhones = () => read(OWNER_PHONES_KEY)
export const getBankCard = () => read(BANK_CARD_KEY)
export const isAiSwitchedOn = async () => (await read(AI_SWITCH_KEY)).on
export const getAiCheck = () => read(AI_CHECK_KEY)

export async function saveSetting<K extends Key>(key: K, value: NonNullable<Value<K>>) {
  await db.setting.upsert({ where: { key }, update: { value }, create: { key, value } })
}
