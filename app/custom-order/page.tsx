import { getOrderDays } from '@/lib/settings'
import { CustomOrderBuilder } from '@/components/custom-order/CustomOrderBuilder'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta({
  path: '/custom-order',
  title: 'سفارش اختصاصی',
  description: 'باکس شکلات یا کریستال رو برای تولد، سالگرد یا مراسم، دقیقاً همون‌طور که می‌خوای سفارش بده.',
})

/** Saving the days in the panel refreshes this page; this is the safety net. */
export const revalidate = 300

export default async function Page() {
  const { custom } = await getOrderDays()
  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto max-w-5xl">
        <CustomOrderBuilder days={custom} />
      </div>
    </div>
  )
}
