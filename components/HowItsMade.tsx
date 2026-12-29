import { toPersianDigits } from '@/lib/format'

const STEPS = [
  {
    titleFa: 'شربت و شعله',
    bodyFa:
      'شکر و آب روی شعله می‌رن تا به دمای دقیقی برسن. چند درجه بالاتر یا پایین‌تر، و کریستال دیگه اون شفافیت رو نداره.',
  },
  {
    titleFa: 'رنگ و طعم',
    bodyFa:
      'طعم و رنگ هر بچ جداگانه ساخته می‌شه. برای همینه که هندونه و انگور و انبه، هر کدوم رنگ خودشون رو دارن.',
  },
  {
    titleFa: 'صبر کردن',
    bodyFa:
      'کریستال‌ها باید در محیط خشک و خنک آروم خشک بشن. این مرحله رو نمی‌شه عجله کرد؛ عجله یعنی کریستالِ کدر.',
  },
  {
    titleFa: 'بریدن و بسته‌بندی',
    bodyFa:
      'دونه‌دونه بریده و کاتر زده می‌شن، بعد بسته‌بندی می‌شن تا سالم و ترد به دستت برسن.',
  },
] as const

/** The four steps, on the page about the brand. */
export function HowItsMade() {
  return (
    <section aria-labelledby="how-heading" className="mx-auto mt-16 max-w-3xl">
      <h2 id="how-heading" className="section-title">
        چطور ساخته می‌شه
      </h2>
      <p className="mt-2">همه‌چیز دستیه و در بچ‌های کوچیک. محصولات آماده رو از قبل ساختیم؛ سفارش اختصاصی رو بعد از هماهنگی و پرداخت برات می‌سازیم.</p>
      <ol className="mt-8 grid gap-4 sm:grid-cols-2">
        {STEPS.map((step, i) => (
          <li key={step.titleFa} className="rounded-card bg-surface p-6">
            <span className="grid size-9 place-items-center rounded-full bg-violet text-sm font-bold text-white" aria-hidden>
              {toPersianDigits(i + 1)}
            </span>
            <h3 className="mt-3 font-display text-xl text-strong">{step.titleFa}</h3>
            <p className="mt-1.5 leading-loose">{step.bodyFa}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
