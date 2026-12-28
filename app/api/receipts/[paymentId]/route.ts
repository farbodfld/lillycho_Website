import { db } from '@/lib/db'
import { getStaff } from '@/lib/auth/dal'
import { readReceipt } from '@/lib/storage'

/**
 * A payment receipt, for signed-in staff only. The bucket is private and the
 * key never leaves the server, so this route is the only way to a receipt.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ paymentId: string }> }) {
  // The same answer for "not staff" and "no such receipt".
  const missing = () => new Response('Not found', { status: 404 })
  if (!(await getStaff())) return missing()

  const { paymentId } = await params
  const payment = await db.payment.findUnique({
    where: { id: paymentId },
    select: { receiptUrl: true },
  })
  const file = payment?.receiptUrl ? await readReceipt(payment.receiptUrl) : null
  if (!file) return missing()

  return new Response(file.bytes, {
    headers: {
      'Content-Type': file.type,
      'Content-Disposition': file.isPdf ? 'attachment; filename="receipt.pdf"' : 'inline',
      'Cache-Control': 'private, no-store',
    },
  })
}
