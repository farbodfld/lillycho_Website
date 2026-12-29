'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'
import { useCart } from '@/context/CartContext'

const CartDrawer = dynamic(() => import('@/components/CartDrawer').then((module) => module.CartDrawer), { ssr: false })

/** The drawer's code is fetched the first time somebody opens the cart, and stays from then on. */
export function LazyCartDrawer() {
  const { isOpen } = useCart()
  const [wanted, setWanted] = useState(false)
  if (isOpen && !wanted) setWanted(true)
  return wanted ? <CartDrawer /> : null
}
