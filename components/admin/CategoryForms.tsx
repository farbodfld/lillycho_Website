'use client'

import { startTransition, useActionState, useState } from 'react'
import {
  deleteCategoryAction,
  duplicateCategoryAction,
  moveCategoryAction,
  saveCategoryAction,
} from '@/app/actions/admin-catalog'
import type { AdminActionState } from '@/app/actions/admin-products'
import { DeleteAction, MoveButtons, Outcome, RowAction, Toggle } from '@/components/admin/parts'
import { CONTROL, LABEL, TEXT_LINK } from '@/components/admin/styles'
import { formatNumber } from '@/lib/format'
import { Button } from '@/components/ui/Button'

interface CategoryView {
  id: string
  slug: string
  nameFa: string
  leadFa: string
  isActive: boolean
  products: number
}

export function CategoryCard({ category, index, count }: { category: CategoryView; index: number; count: number }) {
  const [editing, setEditing] = useState(false)
  const fields = { id: category.id }

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold text-strong">{category.nameFa}</p>
          <p className="text-sm text-body">{formatNumber(category.products)} محصول</p>
          {!category.isActive && <p className="text-sm font-bold text-warn">پنهان</p>}
        </div>
        <MoveButtons action={moveCategoryAction} id={category.id} label={category.nameFa} index={index} count={count} />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-5">
        <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)} aria-label={`ویرایش ${category.nameFa}`} className={TEXT_LINK}>
          {editing ? 'بستن' : 'ویرایش'}
        </button>
        <RowAction action={duplicateCategoryAction} fields={fields} label={`کپی ${category.nameFa}`}>
          کپی
        </RowAction>
        <DeleteAction
          action={deleteCategoryAction}
          fields={fields}
          label={`حذف ${category.nameFa}`}
          question={`دسته‌ی «${category.nameFa}» حذف بشه؟ اگه محصول‌هاش سفارش داشته باشن، فقط پنهان می‌شه.`}
        />
      </div>
      {editing && (
        <div className="mt-3 border-t border-line pt-4">
          <CategoryForm category={category} />
        </div>
      )}
    </>
  )
}

export function CategoryForm({ category }: { category?: CategoryView }) {
  const [state, act, pending] = useActionState<AdminActionState, FormData>(saveCategoryAction, {})

  return (
    <form
      // Sent by hand so that a refused form keeps what was typed.
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        startTransition(() => act(data))
      }}
      className="grid gap-4"
    >
      <input type="hidden" name="id" value={category?.id ?? ''} />
      <label className={LABEL}>
        اسم دسته
        <input name="nameFa" required maxLength={40} defaultValue={category?.nameFa} className={`${CONTROL} font-normal`} />
      </label>
      <label className={LABEL}>
        یه خط توضیح (اختیاری)
        <input name="leadFa" maxLength={200} defaultValue={category?.leadFa} className={`${CONTROL} font-normal`} />
      </label>
      {!category && (
        <label className={LABEL}>
          آدرس انگلیسی (اختیاری)
          <input name="slug" dir="ltr" autoCapitalize="none" spellCheck={false} placeholder="energy-bars" className={`${CONTROL} font-normal`} />
        </label>
      )}
      <Toggle name="isActive" label="نمایش در فروشگاه" defaultChecked={category?.isActive ?? true} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>
          {category ? 'ذخیره' : 'ساختن دسته'}
        </Button>
        <Outcome state={state} />
      </div>
    </form>
  )
}
