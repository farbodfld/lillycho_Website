import { orderPolicy } from '@/data/site'
import { getOrderDays } from '@/lib/settings'
import { PolicyPage } from '@/components/PolicyPage'
import { pageMeta } from '@/lib/seo'

/** Saving the days in the panel refreshes this page; this is the safety net. */
export const revalidate = 300

export const metadata = pageMeta({
  path: '/terms',
  title: 'شرایط استفاده',
  description: 'قرارمون با هم وقتی از لی‌لی‌چو سفارش می‌دی: زمان آماده شدن، پرداخت، ارسال و لغو.',
})

/** The same policy the FAQ and product pages show, so the two cannot disagree. */
export default async function TermsPage() {
  const policy = orderPolicy(await getOrderDays())
  return (
    <PolicyPage
      titleFa="شرایط استفاده"
      leadFa="وقتی از لی‌لی‌چو سفارش می‌دی، قرارمون با هم اینه."
      demoFa="این سایت فعلاً نسخه‌ی نمایشیه. سفارش‌ها و پرداخت‌هاش آزمایشی‌ان: پولی جابه‌جا نمی‌شه و چیزی ساخته یا ارسال نمی‌شه."
      sections={policy.map((item) => ({ titleFa: item.titleFa, bodyFa: [item.bodyFa] }))}
      updatedFa="۸ دی ۱۴۰۵"
    />
  )
}
