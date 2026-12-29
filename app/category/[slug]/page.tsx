import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { getCategories, getProductsByCategory } from '@/lib/catalog'
import { toListing } from '@/lib/listing'
import { oldCategory } from '@/lib/old-addresses'
import { breadcrumbs, pageMeta } from '@/lib/seo'
import { ProductBrowser } from '@/components/ProductBrowser'
import { StructuredData } from '@/components/StructuredData'

/** Actions refresh this page when stock or prices change; this is the safety net. */
export const revalidate = 300

export async function generateStaticParams() {
  return (await getCategories()).map(({ slug }) => ({ slug }))
}

/** What is worth knowing before choosing. Categories made in the panel have only their own line. */
const ABOUT: Record<string, { descriptionFa: string; titleFa: string; bodyFa: string; links: { href: string; labelFa: string }[] }> = {
  crystals: {
    descriptionFa: 'کریستال خوراکی دست‌ساز لی‌لی‌چو در طعم‌های میوه‌ای، آدامس و تافی، با قیمت و موجودی و ارسال به سراسر ایران.',
    titleFa: 'قبل از انتخاب کریستال',
    bodyFa:
      'هر کریستال یه طعم داره و رنگش مال همون طعمه. اگه می‌خوای چندتا رو با هم امتحان کنی، پک رنگین‌کمان هفت طعم رو یکجا داره. جای کریستال‌ها خشک و خنکه، نه یخچال؛ فقط جار ترش باید توی یخچال بمونه.',
    links: [
      { href: '/guides/edible-crystal', labelFa: 'کریستال خوراکی چیه؟' },
      { href: '/guides/crystal-storage', labelFa: 'راهنمای نگهداری' },
    ],
  },
  chocolates: {
    descriptionFa: 'شکلات‌های دست‌ساز لی‌لی‌چو برای هدیه و تولد: قلب، باکس و مدل‌های خاص، با قیمت و موجودی و ارسال به سراسر ایران.',
    titleFa: 'قبل از انتخاب شکلات',
    bodyFa:
      'همه‌چیز با دست ساخته می‌شه، پس ممکنه جزئیاتش کمی با عکس فرق داشته باشه. اگه رنگ، نوشته یا چیدمان خاصی می‌خوای، سفارش اختصاصی بده.',
    links: [
      { href: '/custom-order', labelFa: 'سفارش اختصاصی' },
      { href: '/shipping', labelFa: 'ارسال و لغو سفارش' },
    ],
  },
}

const find = async (slug: string) => (await getCategories()).find((category) => category.slug === slug)

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const category = await find(slug)
  if (!category) return {}
  return pageMeta({
    path: slug === 'courses' ? '/course' : `/category/${slug}`,
    title: category.nameFa,
    description: ABOUT[slug]?.descriptionFa ?? (category.leadFa || `${category.nameFa} لی‌لی‌چو با قیمت و موجودی، و ارسال به سراسر ایران.`),
  })
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [category, products] = await Promise.all([find(slug), getProductsByCategory(slug)])
  if (!category) {
    const now = await oldCategory(slug)
    if (now) (now.permanent ? permanentRedirect : redirect)(now.path)
    notFound()
  }
  const about = ABOUT[slug]

  return (
    <div className="wrap pt-8 lg:pt-12">
      <StructuredData things={[breadcrumbs([{ nameFa: category.nameFa, path: `/category/${slug}` }])]} />
      <h1 className="section-title">{category.nameFa}</h1>
      {category.leadFa && <p className="mt-1.5 max-w-2xl">{category.leadFa}</p>}
      <ProductBrowser products={toListing(products)} />
      {about && (
        <section aria-labelledby="about-heading" className="mt-14 max-w-2xl">
          <h2 id="about-heading" className="font-display text-2xl text-strong">{about.titleFa}</h2>
          <p className="mt-2 leading-loose">{about.bodyFa}</p>
          <p className="mt-2 flex flex-wrap gap-x-8">
            {about.links.map(({ href, labelFa }) => (
              <Link key={href} href={href} className="inline-flex min-h-11 items-center text-brand underline underline-offset-4">
                {labelFa}
              </Link>
            ))}
          </p>
        </section>
      )}
    </div>
  )
}
