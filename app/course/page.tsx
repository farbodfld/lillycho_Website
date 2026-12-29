import { notFound } from 'next/navigation'
import { getProductBySlug } from '@/lib/catalog'
import { firstAvailable } from '@/lib/catalog-types'
import { formatToman } from '@/lib/format'
import { ProductImage } from '@/components/ProductImage'
import { BuyCourse } from '@/components/product/BuyCourse'
import { ButtonLink } from '@/components/ui/Button'
import { breadcrumbs, courseData, pageMeta } from '@/lib/seo'
import { StructuredData } from '@/components/StructuredData'

/** Actions refresh this page when stock or prices change; this is the safety net. */
export const revalidate = 300

const DESCRIPTION = 'آموزش ساخت کریستال خوراکی از پایه: مواد و ابزار، ۶ مدل کریستال، بسته‌بندی، قیمت‌گذاری و پشتیبانی.'

export const metadata = pageMeta({
  path: '/course',
  title: 'دوره آنلاین کریستال خوراکی',
  description: DESCRIPTION,
})

/** From the course product page on lillycho.ir. */
const CURRICULUM = [
  'تاریخچه کریستال‌ها',
  'توضیحات و نکات مواد اولیه',
  'توضیحات و نکات ابزار',
  'مراحل درست کردن کریستال‌ها',
  '۶ مدل مختلف کریستال',
  'بریدن و کاتر زدن کریستال‌ها',
  'خشک کردن درست کریستال‌ها',
  '۳ مدل مختلف دکور',
  'راهنمای بسته‌بندی',
  'راهنمای قیمت‌گذاری',
  'پشتیبانی و راهنمایی برای رفع اشکالات',
] as const

export default async function CoursePage() {
  const course = await getProductBySlug('edible-crystal-course')
  if (!course) notFound()
  const lead = firstAvailable(course.variants ?? [])

  return (
    <div>
      <StructuredData things={[courseData(course, DESCRIPTION), breadcrumbs([{ nameFa: 'دوره آنلاین', path: '/course' }])]} />
      <section className="px-6 pt-16 pb-20 sm:px-10">
        <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1fr_0.8fr]">
          <div>
            <p className="text-sm text-brand">دوره آنلاین</p>
            <h1 className="font-display mt-3 text-4xl leading-tight text-strong md:text-6xl">
              کریستال خوراکی، از پایه تا فروش
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-loose text-body">
              اگر دوست داری کریستال‌های خوراکی خوش‌رنگ و جذاب رو یاد بگیری و بتونی از این مهارت
              برای راه‌اندازی کسب‌وکار خودت استفاده کنی، این دوره برای توئه.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-6">
              {lead && lead.stock > 0 ? (
                <BuyCourse variantId={lead.id} />
              ) : (
                <ButtonLink href={`/product/${course.slug}`} size="lg">
                  خبرم کن
                </ButtonLink>
              )}
              <p className="font-display text-3xl text-brand">{formatToman(course.priceToman)}</p>
            </div>
          </div>

          <ProductImage
            product={course}
            alt="دوره آنلاین آموزش کریستال خوراکی لی‌لی‌چو"
            sizes="(max-width: 1024px) 92vw, 440px"
            priority
            className="aspect-square"
          />
        </div>
      </section>

      <section aria-labelledby="curriculum-heading" className="on-dark px-6 py-20 sm:px-10">
        <div className="mx-auto max-w-4xl">
          <h2 id="curriculum-heading" className="font-display text-3xl text-strong">
            سرفصل‌های دوره
          </h2>
          <ol className="mt-8 grid gap-x-10 gap-y-3 sm:grid-cols-2">
            {CURRICULUM.map((item) => (
              <li key={item} className="flex items-baseline gap-3 text-base text-body">
                <span className="size-1.5 shrink-0 rotate-45 bg-brand" aria-hidden />
                {item}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="who-heading" className="px-6 py-20 sm:px-10">
        <div className="mx-auto max-w-3xl">
          <h2 id="who-heading" className="font-display text-3xl text-strong">
            این دوره مناسب چه کسانیه؟
          </h2>
          <p className="mt-6 text-base leading-loose text-body">
            فرقی نمی‌کنه که کاملاً مبتدی باشی یا قبلاً تجربه کار با کریستال خوراکی رو داشته باشی؛
            این دوره از پایه آموزش داده می‌شه و می‌تونی قدم‌به‌قدم همراه آموزش‌ها پیش بری.
          </p>
          <p className="mt-4 text-base leading-loose text-body">
            اگر به دنبال یادگیری یک مهارت جدید یا راه‌اندازی یک کسب‌وکار خانگی هستی، سرفصل‌های
            قیمت‌گذاری و بسته‌بندی همون چیزیه که لازم داری.
          </p>
        </div>
      </section>
    </div>
  )
}
