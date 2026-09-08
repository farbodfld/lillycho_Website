import type { Metadata } from 'next'
import { CustomOrderBuilder } from '@/components/custom-order/CustomOrderBuilder'

export const metadata: Metadata = {
  title: 'سفارش اختصاصی',
  description: 'باکس شکلات یا کریستال، دقیقاً همون‌طور که می‌خوای.',
}

export default function Page() {
  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto max-w-5xl">
        <CustomOrderBuilder />
      </div>
    </div>
  )
}
