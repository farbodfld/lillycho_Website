import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { getCarriers, getProductBySlug, getProductSlugs, getRelatedProducts } from '@/lib/catalog'
import { toCard } from '@/lib/catalog-types'
import { oldProduct } from '@/lib/old-addresses'
import { breadcrumbs, pageMeta, productData, productSentence } from '@/lib/seo'
import { getGiftCardPrice, getOrderDays } from '@/lib/settings'
import { CANCELLATION_FA, READY_PAID_FA } from '@/data/site'
import { ProductDetail } from '@/components/product/ProductDetail'
import { ProductCard } from '@/components/ProductCard'
import { StructuredData } from '@/components/StructuredData'
import { Disclosure } from '@/components/ui/Accordion'

/** Actions refresh this page when stock or prices change; this is the safety net. */
export const revalidate = 300

export async function generateStaticParams() {
  const slugs = await getProductSlugs()
  return slugs.map((slug) => ({ slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const product = await getProductBySlug(slug)
  if (!product) return {}
  const days = await getOrderDays()
  return pageMeta({
    // A course is found through its own page.
    path: product.isDigital ? '/course' : `/product/${product.slug}`,
    title: product.nameFa,
    description: productSentence(product, days.ready),
    image: product.images[0],
  })
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = await getProductBySlug(slug)
  if (!product) {
    const now = await oldProduct(slug)
    if (now) (now.permanent ? permanentRedirect : redirect)(now.path)
    notFound()
  }

  const [related, days, giftCardToman, carriers] = await Promise.all([
    getRelatedProducts(product),
    getOrderDays(),
    getGiftCardPrice(),
    getCarriers(),
  ])
  const { sizeFa, ingredientsFa, allergensFa, storageFa } = product.facts

  return (
    <div className="wrap lg:pt-6">
      <StructuredData
        things={[
          ...(product.isDigital ? [] : [productData(product)]),
          breadcrumbs([
            { nameFa: product.categoryNameFa, path: product.isDigital ? '/course' : `/category/${product.category}` },
            { nameFa: product.nameFa, path: `/product/${product.slug}` },
          ]),
        ]}
      />
      <nav aria-label="مسیر" className="hidden items-center gap-2 text-2xs text-soft lg:flex">
        <Link href="/" className="inline-flex min-h-11 min-w-11 items-center transition-colors hover:text-strong">
          صفحه اصلی
        </Link>
        <span aria-hidden>/</span>
        <Link
          href={`/category/${product.category}`}
          className="inline-flex min-h-11 min-w-11 items-center transition-colors hover:text-strong"
        >
          {product.categoryNameFa}
        </Link>
      </nav>

      <ProductDetail product={product} readyDays={days.ready} carriers={carriers} giftCardToman={giftCardToman}>
        {/* A section the brand has not filled in is not shown at all. */}
        <div className="mt-6.5 border-b border-line">
          {sizeFa && (
            <Disclosure titleFa="اندازه و وزن" open>
              <Lines text={sizeFa} />
            </Disclosure>
          )}
          {product.descriptionHtml && (
            <Disclosure titleFa="توضیحات" open={!sizeFa}>
              {/* Sanitised to a small tag subset when it is saved: lib/sanitize-html.ts. */}
              <div className="prose-fa" dangerouslySetInnerHTML={{ __html: product.descriptionHtml }} />
            </Disclosure>
          )}
          {(ingredientsFa || allergensFa) && (
            <Disclosure
              titleFa={
                ingredientsFa && allergensFa
                  ? 'مواد تشکیل‌دهنده و آلرژی‌زاها'
                  : ingredientsFa
                    ? 'مواد تشکیل‌دهنده'
                    : 'آلرژی‌زاها'
              }
            >
              {ingredientsFa && <Lines text={ingredientsFa} />}
              {allergensFa && (
                <div className={ingredientsFa ? 'mt-3' : undefined}>
                  <strong className="text-strong">آلرژی‌زاها</strong>
                  <Lines text={allergensFa} />
                </div>
              )}
            </Disclosure>
          )}
          {!product.isDigital && (
            <Disclosure titleFa={storageFa ? 'نگهداری و لغو سفارش' : 'پرداخت و لغو سفارش'}>
              {storageFa && <Lines text={storageFa} />}
              <p className={storageFa ? 'mt-3' : undefined}>
                {READY_PAID_FA} {CANCELLATION_FA}
              </p>
            </Disclosure>
          )}
        </div>
      </ProductDetail>

      {related.length > 0 && (
        <section aria-labelledby="related-heading" className="later [--tall:18rem] lg:[--tall:26rem] mt-6 lg:mt-20">
          <h2 id="related-heading" className="font-display text-[1.4375rem] text-strong lg:text-[1.75rem]">
            کنارش اینا هم خوبه
          </h2>
          <ul className="-mx-4 mt-3 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:mt-6 lg:grid lg:grid-cols-4 lg:gap-5 lg:overflow-visible lg:px-0">
            {related.map((item) => (
              <li key={item.slug} className="w-40 shrink-0 snap-start lg:w-auto">
                <ProductCard product={toCard(item)} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** Text from the panel, with the line breaks it was typed with. */
const Lines = ({ text }: { text: string }) => <p className="whitespace-pre-line">{text}</p>
