import type { Metadata } from 'next'
import { PRIVATE } from '@/lib/seo'
import { CartPage } from '@/components/CartPage'

export const metadata: Metadata = { title: 'سبد خرید', robots: PRIVATE }

export default function Page() {
  return <CartPage />
}
