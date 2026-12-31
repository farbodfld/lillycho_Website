import 'server-only'
import { revalidatePath } from 'next/cache'
import type { CustomOrderStatus } from '@prisma/client'
import type { AdminActionState, Staff } from '@/lib/admin/attempt'
import { audit } from '@/lib/audit'
import { db } from '@/lib/db'

/** The shop's answer to a request for something bespoke. The caller has checked `staff`. */
export async function answerCustomOrder(
  staff: Staff,
  requestId: string,
  { status, quoteToman, adminNote }: { status: CustomOrderStatus; quoteToman: number | null; adminNote: string | null },
): Promise<AdminActionState> {
  await db.customOrderRequest.update({ where: { id: requestId }, data: { status, quoteToman, adminNote } })
  await audit(staff, 'custom-order.update', requestId, { status, quoteToman })
  revalidatePath('/admin/custom-orders')
  return { ok: 'ذخیره شد.' }
}
