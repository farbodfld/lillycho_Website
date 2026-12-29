'use client'

import { startTransition, useActionState } from 'react'
import { createProductAction } from '@/app/actions/admin-catalog'
import type { AdminActionState } from '@/app/actions/admin-products'
import { Outcome, Toggle } from '@/components/admin/parts'
import { CONTROL, LABEL } from '@/components/admin/styles'
import { Button } from '@/components/ui/Button'

export function NewProductForm({ categories }: { categories: { id: string; nameFa: string }[] }) {
  const [state, act, pending] = useActionState<AdminActionState, FormData>(createProductAction, {})

  return (
    // Sent by hand so that a refused form keeps what was typed.
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        startTransition(() => act(data))
      }}
      className="mt-5 grid max-w-xl gap-4"
    >
      <label className={LABEL}>
        اسم محصول
        <input name="nameFa" required maxLength={120} className={`${CONTROL} font-normal`} />
      </label>
      <label className={LABEL}>
        دسته
        <select name="categoryId" required defaultValue="" className={`${CONTROL} font-normal`}>
          <option value="" disabled>
            انتخاب دسته
          </option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.nameFa}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <label className={LABEL}>
          قیمت (تومان)
          <input name="priceToman" required inputMode="numeric" dir="ltr" className={`${CONTROL} font-normal`} />
        </label>
        <label className={LABEL}>
          موجودی
          <input name="stock" required inputMode="numeric" dir="ltr" className={`${CONTROL} font-normal`} />
        </label>
      </div>
      <label className={LABEL}>
        آدرس انگلیسی (اختیاری)
        <input name="slug" dir="ltr" autoCapitalize="none" spellCheck={false} placeholder="chocolate-bear" className={`${CONTROL} font-normal`} />
        <span className="mt-1 block text-2xs font-normal text-soft">
          توی لینک محصول میاد و بعداً عوض نمی‌شه. اگه خالی باشه خودمون یکی می‌سازیم.
        </span>
      </label>
      <Toggle name="isDigital" label="دیجیتاله و ارسال نداره (مثل دوره)" />
      <Button type="submit" size="lg" loading={pending}>
        ساختن محصول
      </Button>
      <Outcome state={state} />
    </form>
  )
}
