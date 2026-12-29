import type { Metadata } from 'next'
import { getOrderDays } from '@/lib/settings'
import { CustomOrderBuilder } from '@/components/custom-order/CustomOrderBuilder'

export const metadata: Metadata = {
  title: 'سفارش اختصاصی',
  description: 'باکس شکلات یا کریستال، دقیقاً همون‌طور که می‌خوای.',
}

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
