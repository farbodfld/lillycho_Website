'use client'

/**
 * The custom order builder.
 *
 * This is the DM conversation, written down. Ten steps, one question per screen
 * on a phone, with a live summary beside it so nobody has to remember what they
 * already said. The draft is written to `localStorage` on every change, because
 * losing eight answers to an accidental refresh is the fastest way to lose the
 * order.
 *
 * It ends the same way every order at this brand ends: a message, ready to send.
 */

import { useEffect, useMemo, useState } from 'react'
import {
  chocolateTypes,
  customOrderOccasions,
  shippingMethods,
} from '@/data/site'
import { buildCustomOrderSummary, handoffLinks, type CustomOrderDraft } from '@/lib/order'
import { submitCustomOrderAction } from '@/app/actions/requests'
import { earliestDelivery, formatJalali, type JalaliDate } from '@/lib/jalali'
import { formatDays, toPersianDigits, type DayRange } from '@/lib/format'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { JalaliDatePicker } from './JalaliDatePicker'
import { useIsMounted } from '@/lib/useMediaQuery'
import { cn } from '@/lib/cn'

const STORAGE_KEY = 'lillycho.custom-order.v1'

const PRODUCT_TYPES = ['شکلات', 'کریستال', 'ترکیبی'] as const

interface Draft extends CustomOrderDraft {
  deliveryJalali?: JalaliDate
}

const STEPS = [
  'مناسبت',
  'نوع محصول',
  'جزئیات',
  'تعداد',
  'بسته‌بندی',
  'تاریخ تحویل',
  'ارسال',
  'بودجه',
  'نمونه',
  'تماس',
] as const

/** Reads a saved draft. Returns an empty draft on the server or on bad JSON. */
function readDraft(): Draft {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Draft) : {}
  } catch {
    return {}
  }
}

/** `days`: how long a custom order takes. No earlier day can be picked. */
export function CustomOrderBuilder({ days }: { days: DayRange }) {
  const [step, setStep] = useState(0)
  // Lazily restored, for the same reason as the cart: no second render pass and
  // no flash of an empty form over a saved draft.
  const [draft, setDraft] = useState<Draft>(readDraft)
  const restored = useIsMounted()
  const [sent, setSent] = useState<{ summary: string; reference: string } | null>(null)
  const [sending, setSending] = useState(false)
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({})

  const earliest = useMemo(() => earliestDelivery(days.max), [days.max])

  useEffect(() => {
    if (!restored) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
    } catch {
      // Storage unavailable; the form still works for this session.
    }
  }, [draft, restored])

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }))

  const toggleChocolate = (type: string) =>
    setDraft((d) => {
      const current = d.chocolateTypes ?? []
      return {
        ...d,
        chocolateTypes: current.includes(type)
          ? current.filter((t) => t !== type)
          : [...current, type],
      }
    })

  const submit = async () => {
    const next: typeof errors = {}
    if (!draft.name?.trim()) next.name = 'اسمت رو بنویس.'
    const phone = (draft.phone ?? '').replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).trim()
    if (!phone) next.phone = 'یه شماره بذار که بتونیم هماهنگ کنیم.'
    else if (!/^09\d{9}$/.test(phone)) next.phone = 'شماره موبایل باید با ۰۹ شروع بشه و ۱۱ رقم باشه.'
    setErrors(next)
    if (Object.keys(next).length) return

    const summary = buildCustomOrderSummary(draft, days)
    setSending(true)
    try {
      // The request is recorded in the admin inbox so it survives a busy week,
      // but the customer still leaves with the message to send — that is how
      // this brand's customers are used to talking to it.
      const result = await submitCustomOrderAction({
        occasion: draft.occasion,
        productType: draft.productType,
        chocolateTypes: draft.chocolateTypes ?? [],
        fillings: draft.fillings,
        crystalFlavours: draft.crystalFlavours,
        quantity: draft.quantity,
        packaging: draft.packaging,
        cardMessage: draft.cardMessage,
        deliveryDateFa: draft.deliveryDate,
        city: draft.city,
        shippingMethod: draft.shipping,
        budget: draft.budget,
        referenceNote: draft.referenceNote,
        name: draft.name ?? '',
        phone: draft.phone ?? '',
        instagram: draft.instagram,
      })

      if (!result.ok) {
        setErrors({ phone: result.message })
        return
      }
      setSent({ summary, reference: result.data.reference })
    } catch {
      // A failure to record it must not cost the customer their message.
      setSent({ summary, reference: '' })
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    const links = handoffLinks(sent.summary)
    return (
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-3xl text-strong md:text-4xl">سفارشت آماده‌ی ارساله 💜</h1>
        <p className="mt-4 text-base leading-loose text-body">
          متن سفارش نوشته شده. بفرستش تا با هم نهاییش کنیم.
        </p>
        {sent.reference && (
          <p className="mt-3 text-sm text-soft">
            شماره پیگیری: <span dir="ltr" className="text-brand">{sent.reference}</span>
          </p>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href={links.whatsapp} size="lg" target="_blank" rel="noopener noreferrer">
            ارسال در واتساپ
          </ButtonLink>
          <ButtonLink
            href={links.telegram}
            size="lg"
            variant="secondary"
            target="_blank"
            rel="noopener noreferrer"
          >
            ارسال در تلگرام
          </ButtonLink>
        </div>

        <pre className="mt-10 overflow-x-auto rounded-2xl bg-surface p-5 text-sm leading-loose whitespace-pre-wrap text-body">
          {sent.summary}
        </pre>

        <button
          type="button"
          onClick={() => {
            window.localStorage.removeItem(STORAGE_KEY)
            setDraft({})
            setStep(0)
            setSent(null)
          }}
          className="mt-6 inline-flex min-h-11 items-center text-sm text-soft underline underline-offset-4 transition-colors hover:text-strong"
        >
          شروع یک سفارش جدید
        </button>
      </div>
    )
  }

  const isLast = step === STEPS.length - 1

  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_0.62fr] lg:gap-16">
      <div>
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="font-display text-3xl text-strong md:text-4xl">سفارش اختصاصی</h1>
          <p className="shrink-0 text-sm text-soft" aria-live="polite">
            قدم {toPersianDigits(step + 1)} از {toPersianDigits(STEPS.length)}
          </p>
        </div>

        <div
          className="mt-4 h-px w-full bg-line"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
          aria-label="پیشرفت سفارش"
        >
          <div
            className="h-px bg-brand transition-[width] duration-500 ease-out"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>

        <div className="mt-10 min-h-[19rem]">
          {step === 0 && (
            <StepShell title="این سفارش برای چه مناسبتیه؟">
              <ChoiceGroup
                label="مناسبت"
                options={customOrderOccasions}
                value={draft.occasion}
                onSelect={(v) => set('occasion', v)}
              />
            </StepShell>
          )}

          {step === 1 && (
            <StepShell title="چی می‌خوای؟">
              <ChoiceGroup
                label="نوع محصول"
                options={PRODUCT_TYPES}
                value={draft.productType}
                onSelect={(v) => set('productType', v)}
              />
            </StepShell>
          )}

          {step === 2 && (
            <StepShell title="بریم سراغ جزئیات" subtitle="هر چقدر دقیق‌تر، نتیجه نزدیک‌تر به ذهنت.">
              <fieldset>
                <legend className="text-sm text-body">نوع شکلات</legend>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {chocolateTypes.map((type) => {
                    const active = draft.chocolateTypes?.includes(type) ?? false
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => toggleChocolate(type)}
                        aria-pressed={active}
                        className={cn(
                          'inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors',
                          active
                            ? 'border-brand text-brand'
                            : 'border-edge text-body hover:border-brand hover:text-strong',
                        )}
                      >
                        {type}
                      </button>
                    )
                  })}
                </div>
              </fieldset>

              <Field
                label="مغز و فیلینگ"
                value={draft.fillings ?? ''}
                onChange={(v) => set('fillings', v)}
                hint="مثلاً پسته، فندق، نوتلا، کارامل."
              />
              <Field
                label="طعم و رنگ کریستال"
                value={draft.crystalFlavours ?? ''}
                onChange={(v) => set('crystalFlavours', v)}
                hint="مثلاً هندونه و انگور، در رنگ‌های قرمز و بنفش."
              />
            </StepShell>
          )}

          {step === 3 && (
            <StepShell title="چه مقدار؟">
              <Field
                label="تعداد یا وزن تقریبی"
                value={draft.quantity ?? ''}
                onChange={(v) => set('quantity', v)}
                hint="مثلاً ۲۴ عدد بن‌بن، یا حدود نیم کیلو کریستال."
              />
            </StepShell>
          )}

          {step === 4 && (
            <StepShell title="بسته‌بندی و کارت">
              <Field
                label="بسته‌بندی"
                value={draft.packaging ?? ''}
                onChange={(v) => set('packaging', v)}
                hint="مثلاً باکس متالایز مشکی با روبان."
              />
              <Field
                label="متن کارت"
                value={draft.cardMessage ?? ''}
                onChange={(v) => set('cardMessage', v)}
                hint="هر چی بنویسی، عیناً روی کارت می‌ره."
                multiline
              />
            </StepShell>
          )}

          {step === 5 && (
            <StepShell
              title="کِی می‌خوایش؟"
              subtitle={`سفارش‌های اختصاصی حداقل ${formatDays(days)} زمان می‌برن.`}
            >
              <JalaliDatePicker
                earliest={earliest}
                value={draft.deliveryJalali}
                onChange={(date) =>
                  setDraft((d) => ({
                    ...d,
                    deliveryJalali: date,
                    deliveryDate: formatJalali(date),
                  }))
                }
              />
            </StepShell>
          )}

          {step === 6 && (
            <StepShell title="کجا بفرستیم؟">
              <Field label="شهر" value={draft.city ?? ''} onChange={(v) => set('city', v)} />
              <ChoiceGroup
                label="روش ارسال"
                options={shippingMethods}
                value={draft.shipping}
                onSelect={(v) => set('shipping', v)}
              />
              <p className="text-2xs leading-loose text-soft">
                هزینه ارسال بر عهده‌ی مشتریه و بعد از هماهنگی محاسبه می‌شه.
              </p>
            </StepShell>
          )}

          {step === 7 && (
            <StepShell title="بودجه‌ی تقریبیت چقدره؟" subtitle="کمک می‌کنه چیزی پیشنهاد بدیم که واقعاً بهت بخوره.">
              <Field
                label="بودجه تقریبی"
                value={draft.budget ?? ''}
                onChange={(v) => set('budget', v)}
                hint="مثلاً حدود ۸۰۰ هزار تومان."
                inputMode="text"
              />
            </StepShell>
          )}

          {step === 8 && (
            <StepShell
              title="نمونه‌ای توی ذهنت هست؟"
              subtitle="عکس رو موقع فرستادن سفارش توی واتساپ یا تلگرام ضمیمه کن."
            >
              <Field
                label="توضیح نمونه"
                value={draft.referenceNote ?? ''}
                onChange={(v) => set('referenceNote', v)}
                hint="اختیاری. مثلاً «شبیه اون باکس قلبی که توی پیجتون بود»."
                multiline
              />
            </StepShell>
          )}

          {step === 9 && (
            <StepShell title="چطور باهات تماس بگیریم؟">
              <Field
                label="نام"
                value={draft.name ?? ''}
                onChange={(v) => set('name', v)}
                error={errors.name}
                autoComplete="name"
                required
              />
              <Field
                label="شماره تماس"
                value={draft.phone ?? ''}
                onChange={(v) => set('phone', v)}
                error={errors.phone}
                hint="مثلاً ۰۹۱۲۳۴۵۶۷۸۹"
                inputMode="tel"
                autoComplete="tel"
                required
              />
              <Field
                label="آیدی اینستاگرام"
                value={draft.instagram ?? ''}
                onChange={(v) => set('instagram', v)}
                hint="اختیاری."
              />
            </StepShell>
          )}
        </div>

        <div className="mt-10 flex items-center gap-3">
          {step > 0 && (
            <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
              قبلی
            </Button>
          )}
          {isLast ? (
            <Button size="lg" onClick={submit} loading={sending}>
              آماده‌سازی سفارش
            </Button>
          ) : (
            <Button size="lg" onClick={() => setStep((s) => s + 1)}>
              بعدی
            </Button>
          )}
        </div>
      </div>

      <aside
        aria-label="خلاصه سفارش"
        className="lg:sticky lg:top-24 lg:h-fit lg:border-s lg:border-line lg:ps-10"
      >
        <h2 className="font-display text-lg text-strong">تا اینجا</h2>
        <SummaryList draft={draft} />
      </aside>
    </div>
  )
}

function StepShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  return (
    <div className="max-w-md space-y-6">
      <div>
        <h2 className="font-display text-2xl leading-snug text-strong">{title}</h2>
        {subtitle && <p className="mt-2 text-sm leading-loose text-soft">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

function ChoiceGroup({
  label,
  options,
  value,
  onSelect,
}: {
  label: string
  options: readonly string[]
  value?: string
  onSelect: (value: string) => void
}) {
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <div className="flex flex-wrap gap-2.5">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onSelect(option)}
            aria-pressed={value === option}
            className={cn(
              'inline-flex min-h-12 items-center rounded-full border px-5 text-base transition-colors',
              value === option
                ? 'border-brand text-brand'
                : 'border-edge text-body hover:border-brand hover:text-strong',
            )}
          >
            {option}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

const SUMMARY_ROWS: { key: keyof CustomOrderDraft; label: string }[] = [
  { key: 'occasion', label: 'مناسبت' },
  { key: 'productType', label: 'نوع محصول' },
  { key: 'chocolateTypes', label: 'نوع شکلات' },
  { key: 'fillings', label: 'مغز و فیلینگ' },
  { key: 'crystalFlavours', label: 'طعم کریستال' },
  { key: 'quantity', label: 'تعداد' },
  { key: 'packaging', label: 'بسته‌بندی' },
  { key: 'cardMessage', label: 'متن کارت' },
  { key: 'deliveryDate', label: 'تاریخ تحویل' },
  { key: 'city', label: 'شهر' },
  { key: 'shipping', label: 'ارسال' },
  { key: 'budget', label: 'بودجه' },
]

function SummaryList({ draft }: { draft: Draft }) {
  const rows = SUMMARY_ROWS.flatMap(({ key, label }) => {
    const value = draft[key]
    const text = Array.isArray(value) ? value.join('، ') : value
    return text?.trim() ? [{ label, text: text.trim() }] : []
  })

  if (rows.length === 0) {
    return (
      <p className="mt-4 text-sm leading-loose text-soft">
        هر چی انتخاب کنی همین‌جا جمع می‌شه، تا آخرش بدونی چی داری سفارش می‌دی.
      </p>
    )
  }

  return (
    <dl className="mt-5 space-y-3">
      {rows.map((row) => (
        <div key={row.label} className="flex gap-3 text-sm">
          <dt className="w-24 shrink-0 text-soft">{row.label}</dt>
          <dd className="text-body">{row.text}</dd>
        </div>
      ))}
    </dl>
  )
}
