/**
 * Order status labels, in Persian.
 *
 * Kept apart from `lib/notify` on purpose: client components need these labels,
 * and `lib/notify` reaches the database. Importing it from the browser pulled
 * the Postgres driver into the client bundle.
 */

const STATUS_FA: Record<string, string> = {
  PENDING_PAYMENT: 'در انتظار پرداخت',
  PAYMENT_REVIEW: 'در حال بررسی رسید',
  PAID: 'پرداخت تأیید شد',
  PREPARING: 'در حال آماده‌سازی',
  SHIPPED: 'ارسال شد',
  DELIVERED: 'تحویل داده شد',
  CANCELLED: 'لغو شد',
  REFUNDED: 'مبلغ عودت داده شد',
}

export const statusLabelFa = (status: string) => STATUS_FA[status] ?? status
