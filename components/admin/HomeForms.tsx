'use client'

import { useActionState, useId } from 'react'
import { changeBestSellersAction, deleteOccasionAction, saveListHeadingAction, saveOccasionAction } from '@/app/actions/admin-home'
import type { AdminActionState } from '@/app/actions/admin-products'
import { toPersianDigits } from '@/lib/format'
import { Button } from '@/components/ui/Button'

interface Choice {
  id: string
  nameFa: string
  /** Active and in stock. */
  onSale: boolean
}

const CONTROL = 'mt-1.5 min-h-12 w-full border border-edge bg-surface px-3 text-base text-strong'
const STEP =
  'inline-flex size-11 items-center justify-center rounded-full border border-edge text-strong hover:bg-line/60 disabled:opacity-35'

function Outcome({ state }: { state: AdminActionState }) {
  if (state.error)
    return (
      <p role="alert" className="w-full text-sm text-danger">
        {state.error}
      </p>
    )
  return state.ok ? (
    <p role="status" className="w-full text-sm text-ok">
      {state.ok}
    </p>
  ) : null
}

const Options = ({ products }: { products: Choice[] }) =>
  products.map((product) => (
    <option key={product.id} value={product.id}>
      {product.nameFa}
      {product.onSale ? '' : ' (ناموجود)'}
    </option>
  ))

export function ListHeadingForm({ heading }: { heading: string }) {
  const [state, act, pending] = useActionState<AdminActionState, FormData>(saveListHeadingAction, {})
  const id = useId()

  return (
    <form action={act} className="mt-5 flex max-w-xl flex-wrap items-end gap-3">
      <div className="min-w-52 flex-1">
        <label htmlFor={id} className="text-sm font-semibold text-strong">
          عنوان این بخش توی سایت
        </label>
        <input id={id} key={heading} name="heading" required maxLength={40} defaultValue={heading} aria-describedby={`${id}-hint`} className={CONTROL} />
      </div>
      <Button type="submit" loading={pending} className="min-h-12">
        ذخیره‌ی عنوان
      </Button>
      <p id={`${id}-hint`} className="w-full text-2xs text-soft">
        فقط وقتی «پرفروش‌ها» بنویس که فهرست از روی فروش واقعی باشه.
      </p>
      <Outcome state={state} />
    </form>
  )
}

export function BestSellerList({ best, products }: { best: string[]; products: Choice[] }) {
  const [state, act, pending] = useActionState<AdminActionState, FormData>(changeBestSellersAction, {})
  const selectId = useId()
  const byId = new Map(products.map((product) => [product.id, product]))

  return (
    <div className="mt-5 max-w-xl">
      <ol className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {best.map((id, index) => {
          const product = byId.get(id)!
          return (
            <li key={id} className="px-4 py-2">
              <form action={act} className="flex items-center gap-1.5">
                <input type="hidden" name="productId" value={id} />
                <span className="min-w-0 flex-1 text-sm font-semibold text-strong">
                  {toPersianDigits(index + 1)}. {product.nameFa}
                  {!product.onSale && <span className="block text-2xs font-normal text-warn">ناموجود، فعلاً پنهانه</span>}
                </span>
                <button name="change" value="up" disabled={pending || index === 0} className={STEP} aria-label={`بالا بردن ${product.nameFa}`}>
                  ↑
                </button>
                <button name="change" value="down" disabled={pending || index === best.length - 1} className={STEP} aria-label={`پایین بردن ${product.nameFa}`}>
                  ↓
                </button>
                <button name="change" value="remove" disabled={pending} className={STEP} aria-label={`برداشتن ${product.nameFa}`}>
                  ×
                </button>
              </form>
            </li>
          )
        })}
        {!best.length && <li className="p-4 text-sm">هنوز چیزی انتخاب نشده، پس این بخش توی سایت دیده نمی‌شه.</li>}
      </ol>

      <form action={act} className="mt-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="change" value="add" />
        <div className="min-w-52 flex-1">
          <label htmlFor={selectId} className="text-sm font-semibold text-strong">
            اضافه کردن به فهرست
          </label>
          <select id={selectId} name="productId" required defaultValue="" className={CONTROL}>
            <option value="" disabled>
              انتخاب محصول
            </option>
            <Options products={products.filter((product) => !best.includes(product.id))} />
          </select>
        </div>
        <Button type="submit" loading={pending} className="min-h-12">
          اضافه کن
        </Button>
        <Outcome state={state} />
      </form>
    </div>
  )
}

export function OccasionForm({
  occasion,
  products,
  nextOrder = 1,
}: {
  occasion?: { id: string; nameFa: string; lineFa: string; productId: string; sortOrder: number }
  products: Choice[]
  nextOrder?: number
}) {
  const [saved, save, saving] = useActionState<AdminActionState, FormData>(saveOccasionAction, {})
  const [removed, remove, removing] = useActionState<AdminActionState, FormData>(deleteOccasionAction, {})
  const id = useId()

  return (
    <form action={save} className="grid max-w-3xl gap-4 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-[1fr_1fr_5rem]">
      <input type="hidden" name="id" value={occasion?.id ?? ''} />
      <div>
        <label htmlFor={`${id}-name`} className="text-sm font-semibold text-strong">
          مناسبت
        </label>
        <input id={`${id}-name`} name="nameFa" required maxLength={40} defaultValue={occasion?.nameFa} placeholder="مثلاً روز مادر" className={CONTROL} />
      </div>
      <div>
        <label htmlFor={`${id}-product`} className="text-sm font-semibold text-strong">
          هدیه
        </label>
        <select id={`${id}-product`} name="productId" required defaultValue={occasion?.productId ?? ''} className={CONTROL}>
          <option value="" disabled>
            انتخاب محصول
          </option>
          <Options products={products} />
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-order`} className="text-sm font-semibold text-strong">
          ترتیب
        </label>
        <input id={`${id}-order`} name="sortOrder" inputMode="numeric" defaultValue={toPersianDigits(occasion?.sortOrder ?? nextOrder)} className={CONTROL} />
      </div>
      <div className="sm:col-span-3">
        <label htmlFor={`${id}-line`} className="text-sm font-semibold text-strong">
          یه خط درباره‌ش (اختیاری)
        </label>
        <input id={`${id}-line`} name="lineFa" maxLength={120} defaultValue={occasion?.lineFa} className={CONTROL} />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <Button type="submit" loading={saving}>
          {occasion ? 'ذخیره' : 'اضافه کن'}
        </Button>
        {occasion && (
          <Button type="submit" variant="ghost" formAction={remove} formNoValidate loading={removing}>
            حذف
          </Button>
        )}
        <Outcome state={removed.error ? removed : saved} />
      </div>
    </form>
  )
}
