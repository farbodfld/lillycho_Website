'use client'

import Link from 'next/link'
import { useEffect, useId, useState } from 'react'
import { useCart } from '@/context/CartContext'
import type { CardProduct } from '@/lib/catalog-types'
import { firstQuantity } from '@/lib/cart-view'
import { formatToman, toPersianDigits } from '@/lib/format'
import { firstChoice, variantFor } from '@/lib/options'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/Button'
import { Sheet } from '@/components/ui/Sheet'
import { ProductImage } from '@/components/ProductImage'
import { OptionGroups } from '@/components/product/OptionGroups'

/**
 * Buying from a list. A simple product goes straight into the cart; one with
 * options asks for them first, with what can be had already chosen. The page
 * stays where it is: the button turns into a tick and the cart's number grows.
 */
export function QuickAdd({ product, className }: { product: CardProduct; className?: string }) {
  const { add, lines } = useCart()
  const [asking, setAsking] = useState(false)
  const [state, setState] = useState<'idle' | 'busy' | 'added'>('idle')
  const [error, setError] = useState<string | null>(null)
  const simple = !product.options?.length

  useEffect(() => {
    if (state !== 'added') return
    const timer = setTimeout(() => setState('idle'), 2500)
    return () => clearTimeout(timer)
  }, [state])

  const put = async (variantId: string) => {
    setState('busy')
    setError(null)
    const refused = await add(variantId, firstQuantity(lines, product), { quiet: true })
    setState(refused ? 'idle' : 'added')
    setError(refused)
    if (!refused) setAsking(false)
  }

  const added = state === 'added'
  return (
    <>
      <button
        type="button"
        disabled={state === 'busy'}
        onClick={() => (simple ? void put(product.variants[0].id) : setAsking(true))}
        aria-label={`افزودن به سبد: ${product.nameFa}`}
        aria-haspopup={simple ? undefined : 'dialog'}
        className={cn(
          'inline-flex size-11.5 items-center justify-center rounded-full text-sm font-bold text-plum transition-colors active:scale-95 disabled:opacity-60 lg:w-auto lg:px-5',
          added ? 'bg-white' : 'bg-gold hover:bg-gold-bright',
          className,
        )}
      >
        <svg className="lg:hidden" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={added ? 'M5 12.5 10 17.5 19.5 7' : 'M12 5v14M5 12h14'} />
        </svg>
        <span className="hidden lg:inline">{added ? 'توی سبده' : 'افزودن به سبد'}</span>
      </button>
      <span role="status" className="sr-only">
        {added ? `${product.nameFa} به سبد اضافه شد` : ''}
      </span>
      {error && !asking && (
        <p role="alert" className="absolute inset-x-2 top-2 rounded-xl bg-white p-2 text-2xs text-danger">
          {error}
        </p>
      )}
      {asking && (
        <OptionSheet product={product} busy={state === 'busy'} error={error} onAdd={put} onClose={() => setAsking(false)} />
      )}
    </>
  )
}

function OptionSheet({
  product,
  busy,
  error,
  onAdd,
  onClose,
}: {
  product: CardProduct
  busy: boolean
  error: string | null
  onAdd: (variantId: string) => void
  onClose: () => void
}) {
  const [choice, setChoice] = useState(() => firstChoice(product.variants))
  const name = useId()
  const variant = variantFor(product.variants, choice)

  return (
    <Sheet label={`انتخاب ${product.nameFa}`} onClose={onClose}>
      <div className="flex items-center gap-4 pe-12">
        <ProductImage product={product} alt="" sizes="96px" className="size-24 shrink-0 rounded-2xl lg:rounded-2xl" />
        <div>
          <h2 className="text-lg leading-relaxed font-bold text-strong">{product.nameFa}</h2>
          <p className="font-bold text-brand" aria-live="polite">
            {variant ? formatToman(variant.priceToman) : 'این ترکیب رو نداریم'}
          </p>
          {product.minQuantity > 1 && (
            <p className="text-sm">حداقل سفارش: {toPersianDigits(product.minQuantity)} عدد</p>
          )}
        </div>
      </div>

      <OptionGroups groups={product.options ?? []} variants={product.variants} choice={choice} onChange={setChoice} name={name} />

      {error && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      )}
      <Button
        variant="buy"
        size="lg"
        className="mt-6 w-full"
        loading={busy}
        disabled={!variant || variant.stock <= 0}
        onClick={() => variant && onAdd(variant.id)}
      >
        افزودن به سبد
      </Button>
      <p className="mt-2 text-center">
        <Link
          href={`/product/${product.slug}`}
          className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4"
        >
          دیدن صفحه‌ی محصول
        </Link>
      </p>
    </Sheet>
  )
}
