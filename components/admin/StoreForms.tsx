'use client'

import { useActionState } from 'react'
import type { OrderDays } from '@/lib/settings'
import type { AdminActionState } from '@/app/actions/admin-products'
import {
  deleteCouponAction,
  saveBankCardAction,
  saveGiftCardAction,
  saveOrderDaysAction,
  saveOwnerPhonesAction,
  saveCouponAction,
  saveShippingMethodAction,
} from '@/app/actions/admin-store'
import { updateCustomOrderAction } from '@/app/actions/requests'
import { Button } from '@/components/ui/Button'

/**
 * The small forms behind the admin's store pages. Each is its own form with its
 * own result line, so saving one coupon can never touch another.
 */

const INPUT =
  'mt-1.5 min-h-12 w-full rounded-lg border border-edge bg-surface px-3 text-base text-strong'

function Result({ state }: { state: AdminActionState }) {
  if (state.error) {
    return (
      <p role="alert" className="w-full text-sm text-danger">
        {state.error}
      </p>
    )
  }
  if (state.ok) return <p className="w-full text-sm text-ok">{state.ok}</p>
  return null
}

function TextField({
  id,
  name,
  label,
  defaultValue,
  ltr,
  placeholder,
  required,
  type = 'text',
}: {
  id: string
  name: string
  label: string
  defaultValue?: string | number | null
  ltr?: boolean
  placeholder?: string
  required?: boolean
  type?: string
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-strong">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={defaultValue ?? ''}
        dir={ltr ? 'ltr' : undefined}
        placeholder={placeholder}
        required={required}
        inputMode={ltr && type === 'text' ? 'numeric' : undefined}
        className={INPUT}
      />
    </div>
  )
}

function ActiveToggle({ defaultChecked }: { defaultChecked: boolean }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-body">
      <input
        type="checkbox"
        name="isActive"
        defaultChecked={defaultChecked}
        className="size-5 accent-violet"
      />
      فعال
    </label>
  )
}

// ─── Coupons ────────────────────────────────────────────────────────────────

export interface CouponView {
  id: string
  code: string
  type: 'PERCENT' | 'FIXED'
  value: number
  minSubtotalToman: number | null
  maxUses: number | null
  startsAt: string | null
  endsAt: string | null
  isActive: boolean
}

export function CouponForm({ coupon }: { coupon?: CouponView }) {
  const [state, formAction, pending] = useActionState(saveCouponAction, {})
  const key = coupon?.id ?? 'new'

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {coupon && <input type="hidden" name="id" value={coupon.id} />}

      <TextField id={`code-${key}`} name="code" label="کد" defaultValue={coupon?.code} ltr required />

      <div>
        <label htmlFor={`type-${key}`} className="block text-sm font-semibold text-strong">
          نوع
        </label>
        <select
          id={`type-${key}`}
          name="type"
          defaultValue={coupon?.type ?? 'PERCENT'}
          className={`${INPUT}`}
        >
          <option value="PERCENT">درصدی</option>
          <option value="FIXED">مبلغ ثابت (تومان)</option>
        </select>
      </div>

      <TextField id={`value-${key}`} name="value" label="مقدار" defaultValue={coupon?.value} ltr required />
      <TextField
        id={`min-${key}`}
        name="minSubtotalToman"
        label="حداقل مبلغ سبد (اختیاری)"
        defaultValue={coupon?.minSubtotalToman}
        ltr
      />
      <TextField
        id={`max-${key}`}
        name="maxUses"
        label="سقف استفاده (خالی = نامحدود)"
        defaultValue={coupon?.maxUses}
        ltr
      />
      <TextField
        id={`starts-${key}`}
        name="startsAt"
        label="شروع (اختیاری)"
        type="date"
        defaultValue={coupon?.startsAt}
        ltr
      />
      <TextField
        id={`ends-${key}`}
        name="endsAt"
        label="پایان (اختیاری)"
        type="date"
        defaultValue={coupon?.endsAt}
        ltr
      />

      <div className="flex items-end gap-4">
        <ActiveToggle defaultChecked={coupon?.isActive ?? true} />
        <Button type="submit" loading={pending}>
          {coupon ? 'ذخیره' : 'ساخت کد'}
        </Button>
      </div>

      <div className="sm:col-span-2 lg:col-span-4">
        <Result state={state} />
      </div>
    </form>
  )
}

export function DeleteCouponButton({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState(deleteCouponAction, {})
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-11 min-w-11 items-center text-sm text-soft underline underline-offset-4 hover:text-danger disabled:opacity-50"
      >
        حذف این کد
      </button>
      <Result state={state} />
    </form>
  )
}

// ─── Shipping ───────────────────────────────────────────────────────────────

export interface ShippingView {
  id: string
  nameFa: string
  descriptionFa: string | null
  costToman: number
  freeOverToman: number | null
  sortOrder: number
  isActive: boolean
}

export function ShippingForm({ method }: { method?: ShippingView }) {
  const [state, formAction, pending] = useActionState(saveShippingMethodAction, {})
  const key = method?.id ?? 'new'

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {method && <input type="hidden" name="id" value={method.id} />}

      <TextField id={`name-${key}`} name="nameFa" label="نام" defaultValue={method?.nameFa} required />
      <div className="sm:col-span-1 lg:col-span-3">
        <TextField
          id={`desc-${key}`}
          name="descriptionFa"
          label="توضیح کوتاه (اختیاری)"
          defaultValue={method?.descriptionFa}
        />
      </div>
      <TextField
        id={`cost-${key}`}
        name="costToman"
        label="هزینه (تومان، ۰ = پس‌کرایه/رایگان)"
        defaultValue={method?.costToman ?? 0}
        ltr
      />
      <TextField
        id={`free-${key}`}
        name="freeOverToman"
        label="رایگان بالای (اختیاری)"
        defaultValue={method?.freeOverToman}
        ltr
      />
      <TextField id={`sort-${key}`} name="sortOrder" label="ترتیب نمایش" defaultValue={method?.sortOrder ?? 0} ltr />

      <div className="flex items-end gap-4 sm:col-span-1 lg:col-span-3">
        <ActiveToggle defaultChecked={method?.isActive ?? true} />
        <Button type="submit" loading={pending}>
          {method ? 'ذخیره' : 'افزودن روش ارسال'}
        </Button>
      </div>

      <div className="sm:col-span-2 lg:col-span-4">
        <Result state={state} />
      </div>
    </form>
  )
}

// ─── Settings ───────────────────────────────────────────────────────────────

export function OrderDaysForm({ days }: { days: OrderDays }) {
  const [state, formAction, pending] = useActionState(saveOrderDaysAction, {})
  return (
    <form action={formAction} className="max-w-2xl space-y-5">
      {(
        [
          ['ready', 'محصولات آماده: چند روز کاری تا ارسال؟'],
          ['custom', 'سفارش اختصاصی: حداقل چند روز کاری؟'],
        ] as const
      ).map(([kind, titleFa]) => (
        <fieldset key={kind}>
          <legend className="text-sm font-semibold text-strong">{titleFa}</legend>
          <div className="mt-2 grid max-w-xs grid-cols-2 gap-4">
            <TextField id={`${kind}Min`} name={`${kind}Min`} label="از" defaultValue={days[kind].min} ltr required />
            <TextField id={`${kind}Max`} name={`${kind}Max`} label="تا" defaultValue={days[kind].max} ltr required />
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" loading={pending}>
          ذخیره‌ی روزها
        </Button>
        <Result state={state} />
      </div>
    </form>
  )
}

export function GiftCardForm({ priceToman }: { priceToman: number }) {
  const [state, formAction, pending] = useActionState(saveGiftCardAction, {})
  return (
    <form action={formAction} className="max-w-xs space-y-4">
      <TextField id="giftPrice" name="priceToman" label="هزینه‌ی کارت (تومان، ۰ = رایگان)" defaultValue={priceToman} ltr required />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" loading={pending}>
          ذخیره‌ی هزینه
        </Button>
        <Result state={state} />
      </div>
    </form>
  )
}

export function BankCardForm({
  card,
}: {
  card: { cardNumber: string; cardHolder: string; bankNameFa: string; noteFa: string }
}) {
  const [state, formAction, pending] = useActionState(saveBankCardAction, {})

  return (
    <form action={formAction} className="grid max-w-2xl gap-4 sm:grid-cols-2">
      <TextField
        id="cardNumber"
        name="cardNumber"
        label="شماره کارت (۱۶ رقم)"
        defaultValue={card.cardNumber}
        placeholder="6037 9900 0000 0000"
        ltr
      />
      <TextField id="cardHolder" name="cardHolder" label="به نام" defaultValue={card.cardHolder} />
      <TextField id="bankNameFa" name="bankNameFa" label="بانک" defaultValue={card.bankNameFa} />

      <div className="sm:col-span-2">
        <label htmlFor="noteFa" className="block text-sm font-semibold text-strong">
          توضیح زیر کارت
        </label>
        <textarea
          id="noteFa"
          name="noteFa"
          defaultValue={card.noteFa}
          rows={3}
          className="mt-1.5 w-full border border-edge bg-surface px-3 py-2 text-base leading-loose text-strong"
        />
      </div>

      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Button type="submit" loading={pending}>
          ذخیره
        </Button>
        <Result state={state} />
      </div>
    </form>
  )
}

// ─── Custom orders ──────────────────────────────────────────────────────────

const CUSTOM_STATUSES = [
  { value: 'NEW', labelFa: 'جدید' },
  { value: 'QUOTED', labelFa: 'قیمت داده شد' },
  { value: 'ACCEPTED', labelFa: 'قبول شد' },
  { value: 'REJECTED', labelFa: 'رد شد' },
  { value: 'CONVERTED', labelFa: 'تبدیل به سفارش' },
] as const

export function CustomOrderForm({
  request,
}: {
  request: { id: string; status: string; quoteToman: number | null; adminNote: string | null }
}) {
  const [state, formAction, pending] = useActionState(updateCustomOrderAction, {})

  return (
    <form action={formAction} className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-3">
      <input type="hidden" name="requestId" value={request.id} />

      <div>
        <label htmlFor={`status-${request.id}`} className="block text-sm font-semibold text-strong">
          وضعیت
        </label>
        <select
          id={`status-${request.id}`}
          name="status"
          defaultValue={request.status}
          className={`${INPUT}`}
        >
          {CUSTOM_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.labelFa}
            </option>
          ))}
        </select>
      </div>

      <TextField
        id={`quote-${request.id}`}
        name="quoteToman"
        label="قیمت پیشنهادی (تومان)"
        defaultValue={request.quoteToman}
        ltr
      />

      <div className="sm:col-span-3">
        <label htmlFor={`note-${request.id}`} className="block text-sm font-semibold text-strong">
          یادداشت داخلی
        </label>
        <textarea
          id={`note-${request.id}`}
          name="adminNote"
          defaultValue={request.adminNote ?? ''}
          rows={2}
          className="mt-1.5 w-full border border-edge bg-surface px-3 py-2 text-base leading-loose text-strong"
        />
      </div>

      <div className="flex flex-wrap items-center gap-4 sm:col-span-3">
        <Button type="submit" loading={pending}>
          ذخیره
        </Button>
        <Result state={state} />
      </div>
    </form>
  )
}

export function OwnerPhonesForm({ phones }: { phones: string[] }) {
  const [state, formAction, pending] = useActionState(saveOwnerPhonesAction, {})

  return (
    <form action={formAction} className="grid max-w-md gap-4">
      <div>
        <label htmlFor="owner-phones" className="block text-sm font-semibold text-strong">
          هر شماره توی یه خط (حداکثر ۵ تا)
        </label>
        <textarea
          id="owner-phones"
          key={phones.join()}
          name="phones"
          defaultValue={phones.join('\n')}
          rows={3}
          dir="ltr"
          inputMode="tel"
          placeholder="09…"
          className="mt-1.5 w-full rounded-lg border border-edge bg-surface px-3 py-2 text-base leading-loose text-strong placeholder:text-soft"
        />
      </div>
      <Button type="submit" loading={pending} className="justify-self-start">
        ذخیره‌ی شماره‌ها
      </Button>
      <Result state={state} />
    </form>
  )
}
