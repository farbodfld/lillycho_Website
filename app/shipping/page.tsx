import { CANCELLATION_FA, leadTimeFa } from '@/data/site'
import { getCarriers } from '@/lib/catalog'
import { getOrderDays } from '@/lib/settings'
import { pageMeta } from '@/lib/seo'
import { PolicyPage } from '@/components/PolicyPage'

/** Saving the days in the panel refreshes this page; this is the safety net. */
export const revalidate = 300

export const metadata = pageMeta({
  path: '/shipping',
  title: 'ارسال و لغو سفارش',
  description: 'سفارش لی‌لی‌چو چند روزه و با چی ارسال می‌شه، هزینه‌ش با کیه و اگه لغوش کنی چی می‌شه.',
})

/** From the policy the brand already has. What happens to goods sent back is not in it, so it is not here. */
export default async function ShippingPage() {
  const [days, carriers] = await Promise.all([getOrderDays(), getCarriers()])
  return (
    <PolicyPage
      titleFa="ارسال و لغو سفارش"
      leadFa="سفارشت کی می‌رسه، با چی می‌رسه، و اگه پشیمون شدی چی می‌شه."
      demoFa="این سایت فعلاً نسخه‌ی نمایشیه و چیزی ارسال نمی‌شه. این متن هم هنوز منتظر تأیید لی‌لی‌چوئه."
      sections={[
        { titleFa: 'چند روزه ارسال می‌شه؟', bodyFa: [leadTimeFa(days)] },
        {
          titleFa: 'با چی و به کجا؟',
          bodyFa: [
            'به سراسر ایران می‌فرستیم.',
            ...carriers.map(({ nameFa, descriptionFa }) => (descriptionFa ? `${nameFa}: ${descriptionFa}` : nameFa)),
          ],
          list: true,
        },
        { titleFa: 'هزینه‌ی ارسال', bodyFa: ['هزینه‌ی ارسال بر عهده‌ی خودته.'] },
        { titleFa: 'لغو سفارش', bodyFa: [CANCELLATION_FA] },
        {
          titleFa: 'سفارشت مشکلی داشت؟',
          bodyFa: ['نام و شماره سفارشت رو توی واتساپ یا تلفنی بهمون بگو تا راهنماییت کنیم.'],
        },
      ]}
      updatedFa="۹ دی ۱۴۰۵"
    />
  )
}
