/**
 * Movement eight: the course.
 *
 * Framed as a business opportunity rather than a hobby class, because that is
 * how the brand's own copy frames it: «بتونی از این مهارت برای راه‌اندازی
 * کسب‌وکار خودت استفاده کنی».
 *
 * Entrance: `settle`.
 */

import { getProductBySlug } from '@/lib/catalog'
import { formatToman } from '@/lib/format'
import { Reveal } from '@/components/Reveal'
import { ProductImage } from '@/components/ProductImage'
import { ButtonLink } from '@/components/ui/Button'

/** Verbatim curriculum from the product page on lillycho.ir. */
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

export async function CourseBlock() {
  const course = await getProductBySlug('edible-crystal-course')
  if (!course) return null

  return (
    <Reveal
      type="settle"
      aria-labelledby="course-heading"
      className="bg-plum px-6 py-28 sm:px-10 md:py-36"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1fr_0.85fr]">
        <div>
          <p data-reveal className="text-sm text-gold">دوره آنلاین</p>
          <h2
            data-reveal
            id="course-heading"
            className="font-display mt-3 text-4xl leading-tight text-cream md:text-5xl"
          >
            کریستال خوراکی رو یاد بگیر و باهاش کار راه بنداز
          </h2>
          <p data-reveal className="mt-5 max-w-lg text-base leading-loose text-mauve">
            از اصول اولیه و مواد لازم تا تکنیک‌های حرفه‌ای، رنگ‌بندی، طعم‌دهی و رفع اشکالات رایج.
            فرقی نمی‌کنه مبتدی باشی یا قبلاً تجربه داشته باشی؛ از پایه آموزش داده می‌شه.
          </p>

          <ul data-reveal className="mt-8 grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {CURRICULUM.map((item) => (
              <li key={item} className="flex items-baseline gap-2 text-sm text-blush">
                <span className="size-1.5 shrink-0 rotate-45 bg-gold" aria-hidden />
                {item}
              </li>
            ))}
          </ul>

          <div data-reveal className="mt-10 flex flex-wrap items-center gap-6">
            <ButtonLink href="/course" size="lg">
              دیدن دوره
            </ButtonLink>
            <p className="font-display text-2xl text-gold">{formatToman(course.priceToman)}</p>
          </div>
        </div>

        <div data-reveal>
          <ProductImage
            product={course}
            alt="دوره آنلاین آموزش کریستال خوراکی لی‌لی‌چو"
            sizes="(max-width: 1024px) 90vw, 420px"
            className="facet-lg aspect-4/5"
            imageClassName="p-8"
          />
        </div>
      </div>
    </Reveal>
  )
}
