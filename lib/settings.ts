import 'server-only'
import { db } from '@/lib/db'

/** What the brand changes in the panel without a deploy, with its starting value. */

export const LIST_HEADING_KEY = 'home.list_heading'
export const LIST_HEADING_DEFAULT = 'پیشنهادهای لی‌لی‌چو'

/** The heading of the chosen products on the home page. */
export async function getListHeading(): Promise<string> {
  const row = await db.setting.findUnique({ where: { key: LIST_HEADING_KEY } })
  return typeof row?.value === 'string' && row.value ? row.value : LIST_HEADING_DEFAULT
}
