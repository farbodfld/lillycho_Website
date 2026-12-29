import 'server-only'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'

type AuditAction =
  | 'variant.update'
  | 'product.update'
  | 'product.image.add'
  | 'product.image.delete'
  | 'product.image.update'
  | 'home.list-heading'
  | 'home.best-sellers'
  | 'home.occasion.save'
  | 'home.occasion.delete'
  | 'order.status'
  | 'order.attention.clear'
  | 'payment.approve'
  | 'payment.reject'
  | 'digital.grant'
  | 'coupon.save'
  | 'coupon.delete'
  | 'shipping.save'
  | 'bank-card.save'
  | 'order-days.save'
  | 'gift-card.save'
  | 'custom-order.update'
  | 'staff.create'
  | 'staff.password'
  | 'staff.remove'

/**
 * Records who changed what in the panel. Pass the transaction client when the
 * change is in one, so the change and its record stand or fall together.
 *
 * Never pass a password, a token or a customer's details as `detail`.
 */
export async function audit(
  actor: { id: string; name: string },
  action: AuditAction,
  entityId: string,
  detail?: Prisma.InputJsonObject,
  client: Prisma.TransactionClient = db,
) {
  await client.auditLog.create({
    data: { actorId: actor.id, actorName: actor.name, action, entityId, detail },
  })
}
