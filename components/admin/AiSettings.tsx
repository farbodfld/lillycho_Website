'use client'

import { useActionState } from 'react'
import { switchAiAction, testAiAction } from '@/app/actions/admin-ai'
import { Outcome, Toggle } from '@/components/admin/parts'
import { Button } from '@/components/ui/Button'
import { formatNumber, formatTehran } from '@/lib/format'

/** The owner's block for the AI: on or off, does it answer, and how much of today is used. */

const PROBLEM = {
  missing: 'تنظیم نشده',
  address: 'آدرسش درست نیست',
  paid: 'این مدل رایگان نیست، پس روشن نمی‌شه',
}

const clock = (at: string) => formatTehran(new Date(at), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

export function AiSettings({ on, check, use, problem, host, model }: {
  on: boolean
  check: { at: string; ok: boolean; ms: number; reason: string } | null
  use: { used: number; limit: number; forCustomers: number; pausedUntil: Date | null }
  problem?: keyof typeof PROBLEM
  host?: string
  model?: string
}) {
  const [switched, switchAction, switching] = useActionState(switchAiAction, {})
  const [tested, testAction, testing] = useActionState(testAiAction, {})

  return (
    <section aria-labelledby="ai-heading">
      <h2 id="ai-heading" className="font-display text-xl text-strong">
        هوش مصنوعی
      </h2>
      <p className="mt-2 mb-6 max-w-2xl text-sm leading-loose text-soft">
        وقتی خاموشه یا جواب نمی‌ده، بقیه‌ی فروشگاه مثل همیشه کار می‌کنه.
      </p>

      <form action={switchAction} className="flex max-w-md flex-wrap items-center gap-4">
        <Toggle key={String(on)} name="on" label="روشن باشه" defaultChecked={on} />
        <Button type="submit" variant="secondary" loading={switching}>
          ذخیره
        </Button>
        <Outcome state={switched} />
      </form>

      <dl className="mt-6 grid max-w-md gap-3 text-sm leading-loose">
        <div>
          <dt className="text-soft">اتصال</dt>
          <dd className="text-strong">
            {problem ? PROBLEM[problem] : <>تنظیم شده: <bdi dir="ltr" className="break-all">{host} · {model}</bdi></>}
          </dd>
        </div>
        <div>
          <dt className="text-soft">مصرف امروز</dt>
          <dd className="text-strong">
            {formatNumber(use.used)} از {formatNumber(use.limit)} درخواست
            <span className="block text-body">
              مشتری‌ها تا {formatNumber(use.forCustomers)} تا؛ بقیه‌ش برای پنل نگه داشته می‌شه.
            </span>
            {use.pausedUntil && <span className="block text-danger">سرویس گفته ظرفیت امروز تموم شده.</span>}
          </dd>
        </div>
        <div>
          <dt className="text-soft">آخرین امتحان</dt>
          <dd className="text-strong">
            {check
              ? `${clock(check.at)}: ${check.ok ? `جواب داد، توی ${formatNumber(Math.round(check.ms / 100) / 10)} ثانیه` : check.reason}`
              : 'هنوز امتحان نشده'}
          </dd>
        </div>
      </dl>

      <form action={testAction} className="mt-6 flex flex-wrap items-center gap-4">
        <Button type="submit" loading={testing} disabled={Boolean(problem)}>
          امتحان اتصال
        </Button>
        <Outcome state={tested} />
      </form>
    </section>
  )
}
