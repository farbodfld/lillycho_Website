import type { Metadata } from 'next'
import { orderPolicy } from '@/data/site'
import { PolicyPage } from '@/components/PolicyPage'

export const metadata: Metadata = {
  title: 'شرایط استفاده',
  description: 'زمان آماده‌سازی، پرداخت، ارسال و لغو سفارش در لی‌لی‌چو.',
}

/** The same policy the FAQ and product pages show, so the two cannot disagree. */
export default function TermsPage() {
  return (
    <PolicyPage
      titleFa="شرایط استفاده"
      leadFa="وقتی از لی‌لی‌چو سفارش می‌دی، قرارمون با هم اینه."
      demoFa="این سایت فعلاً نسخه‌ی نمایشیه. سفارش‌ها و پرداخت‌هاش آزمایشی‌ان: پولی جابه‌جا نمی‌شه و چیزی ساخته یا ارسال نمی‌شه."
      sections={orderPolicy.map((item) => ({ titleFa: item.titleFa, bodyFa: [item.bodyFa] }))}
      updatedFa="۷ دی ۱۴۰۵"
    />
  )
}
