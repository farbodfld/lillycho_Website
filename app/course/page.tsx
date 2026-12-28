import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getProductBySlug } from '@/lib/catalog'
import { formatToman } from '@/lib/format'
import { ProductImage } from '@/components/ProductImage'
import { ButtonLink } from '@/components/ui/Button'
import { contact } from '@/data/site'

/** Actions refresh this page when stock or prices change; this is the safety net. */
export const revalidate = 300

export const metadata: Metadata = {
  title: 'دوره آنلاین کریستال خوراکی',
  description: 'از اصول اولیه تا قیمت‌گذاری و راه‌اندازی کسب‌وکار خودت با کریستال خوراکی.',
}

/** Verbatim from the course product page on lillycho.ir. */
const CURRICULUM = [
  'تاریخچه کریستال ها',
  'توضیحات و نکات مواد اولیه',
  'توضیحات و نکات ابزار',
  'مراحل درست کردن کریستال ها',
  '۶ مدل مختلف کریستال',
  'بریدن و کاتر زدن کریستال ها',
  'خشک کردن درست کریستال ها',
  '۳ مدل مختلف دکور',
  'راهنمای بسته بندی',
  'راهنمای قیمت گذاری',
  'پشتیبانی و راهنمایی برای رفع اشکالات',
] as const

export default async function CoursePage() {
  const course = await getProductBySlug('edible-crystal-course')
  if (!course) notFound()

  return (
    <div className="bg-ink">
      <section className="px-6 pt-16 pb-20 sm:px-10">
        <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1fr_0.8fr]">
          <div>
            <p className="text-sm text-gold">دوره آنلاین</p>
            <h1 className="font-display mt-3 text-4xl leading-tight text-cream md:text-6xl">
              کریستال خوراکی، از پایه تا فروش
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-loose text-mauve">
              اگر دوست داری کریستال‌های خوراکی خوش‌رنگ و جذاب رو یاد بگیری و بتونی از این مهارت
              برای راه‌اندازی کسب‌وکار خودت استفاده کنی، این دوره برای توئه.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-6">
              <ButtonLink
                href={`${contact.whatsapp.url}?text=${encodeURIComponent('سلام! درباره دوره آنلاین کریستال خوراکی سوال داشتم 💜')}`}
                size="lg"
              >
                ثبت‌نام و هماهنگی
              </ButtonLink>
              <p className="font-display text-3xl text-gold">{formatToman(course.priceToman)}</p>
            </div>
          </div>

          <ProductImage
            product={course}
            alt="دوره آنلاین آموزش کریستال خوراکی لی‌لی‌چو"
            sizes="(max-width: 1024px) 92vw, 440px"
            priority
            className="facet-lg aspect-4/5"
            imageClassName="p-8"
          />
        </div>
      </section>

      <section aria-labelledby="curriculum-heading" className="bg-plum px-6 py-20 sm:px-10">
        <div className="mx-auto max-w-4xl">
          <h2 id="curriculum-heading" className="font-display text-3xl text-cream">
            سرفصل‌های دوره
          </h2>
          <ol className="mt-8 grid gap-x-10 gap-y-3 sm:grid-cols-2">
            {CURRICULUM.map((item) => (
              <li key={item} className="flex items-baseline gap-3 text-base text-blush">
                <span className="size-1.5 shrink-0 rotate-45 bg-gold" aria-hidden />
                {item}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="who-heading" className="px-6 py-20 sm:px-10">
        <div className="mx-auto max-w-3xl">
          <h2 id="who-heading" className="font-display text-3xl text-cream">
            این دوره مناسب چه کسانیه؟
          </h2>
          <p className="mt-6 text-base leading-loose text-mauve">
            فرقی نمی‌کنه که کاملاً مبتدی باشی یا قبلاً تجربه کار با کریستال خوراکی رو داشته باشی؛
            این دوره از پایه آموزش داده می‌شه و می‌تونی قدم‌به‌قدم همراه آموزش‌ها پیش بری.
          </p>
          <p className="mt-4 text-base leading-loose text-mauve">
            اگر به دنبال یادگیری یک مهارت جدید یا راه‌اندازی یک کسب‌وکار خانگی هستی، سرفصل‌های
            قیمت‌گذاری و بسته‌بندی همون چیزیه که لازم داری.
          </p>
        </div>
      </section>
    </div>
  )
}
