import type { Metadata } from 'next'
import { contact, site } from '@/data/site'
import type { Product } from '@/lib/catalog-types'
import { formatDays, formatPrice, type DayRange } from '@/lib/format'

/**
 * What search engines and other apps are told about a page. Structured data
 * says only what a visitor can read on the same page.
 */

/** Where this site is: its own address, so links also work in the demo. */
export const SITE_URL = new URL(process.env.BETTER_AUTH_URL || site.url).origin
export const absolute = (path: string) => new URL(path, SITE_URL).href

const SHARE_IMAGE = { url: '/brand/share.jpg', width: 1200, height: 630, alt: `${site.nameFa}، ${site.taglineFa}` }

/** Pages that are for one person only. */
export const PRIVATE: Metadata['robots'] = { index: false, follow: false }

export function pageMeta({ path, title, description, image }: { path: string; title: string; description: string; image?: string }): Metadata {
  const full = `${title} | ${site.nameFa}`
  return {
    title: path === '/' ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: path === '/' ? title : full,
      description,
      url: path,
      siteName: site.nameFa,
      locale: 'fa_IR',
      type: 'website',
      images: [image ? { url: image } : SHARE_IMAGE],
    },
    twitter: { card: 'summary_large_image' },
  }
}

/** A sentence about a product, made of what is known about it. */
export function productSentence(product: Product, days: DayRange): string {
  const price = formatPrice(product.priceToman, product.priceMaxToman)
  if (product.isDigital) return `${product.nameFa} لی‌لی‌چو با قیمت ${price}. لینک دسترسی بعد از پرداخت توی حساب کاربریت میاد.`
  const size = product.facts.sizeFa && !product.facts.sizeFa.includes('\n') ? ` (${product.facts.sizeFa})` : ''
  const first = `${product.nameFa} لی‌لی‌چو${size} با قیمت ${price}.`
  return product.inStock
    ? `${first} دست‌ساز، با ارسال به سراسر ایران در ${formatDays(days)}.`
    : `${first} دست‌سازه و الان ناموجوده؛ شماره‌ت رو بذار تا وقتی رسید خبرت کنیم.`
}

// ─── Structured data ────────────────────────────────────────────────────────

type Thing = { '@type': string; [key: string]: unknown }

const ORGANIZATION_ID = `${SITE_URL}/#organization`

export const organization: Thing = {
  '@type': 'Organization',
  '@id': ORGANIZATION_ID,
  name: site.nameFa,
  alternateName: site.nameLatin,
  url: SITE_URL,
  logo: absolute('/brand/icon-512.png'),
  description: site.taglineFa,
  telephone: `+${contact.phoneIntl}`,
  sameAs: [contact.instagram.url, contact.telegram.url, contact.bale.url],
}

export const website: Thing = {
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#website`,
  name: site.nameFa,
  alternateName: site.nameLatin,
  url: SITE_URL,
  inLanguage: 'fa-IR',
  publisher: { '@id': ORGANIZATION_ID },
}

export const breadcrumbs = (steps: { nameFa: string; path: string }[]): Thing => ({
  '@type': 'BreadcrumbList',
  itemListElement: [{ nameFa: 'صفحه اصلی', path: '/' }, ...steps].map(({ nameFa, path }, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: nameFa,
    item: absolute(path),
  })),
})

/** There is no code for the toman, so prices are given in rials. */
export const inRials = (toman: number) => toman * 10

function offer(product: Product): Thing {
  const shared = {
    priceCurrency: 'IRR',
    availability: `https://schema.org/${product.inStock ? 'InStock' : 'OutOfStock'}`,
    url: absolute(`/product/${product.slug}`),
    seller: { '@id': ORGANIZATION_ID },
  }
  return product.priceMaxToman
    ? {
        '@type': 'AggregateOffer',
        lowPrice: inRials(product.priceToman),
        highPrice: inRials(product.priceMaxToman),
        offerCount: product.variants?.length ?? 1,
        ...shared,
      }
    : { '@type': 'Offer', price: inRials(product.priceToman), itemCondition: 'https://schema.org/NewCondition', ...shared }
}

export const productData = (product: Product): Thing => ({
  '@type': 'Product',
  '@id': `${absolute(`/product/${product.slug}`)}#product`,
  name: product.nameFa,
  ...(product.descriptionFa ? { description: product.descriptionFa } : {}),
  image: product.images.map(absolute),
  sku: product.slug,
  category: product.categoryNameFa,
  brand: { '@type': 'Brand', name: site.nameFa },
  offers: offer(product),
})

export const courseData = (course: Product, description: string): Thing => ({
  '@type': 'Course',
  name: course.nameFa,
  description,
  url: absolute('/course'),
  inLanguage: 'fa-IR',
  provider: { '@type': 'Organization', '@id': ORGANIZATION_ID, name: site.nameFa, url: SITE_URL },
  offers: { ...offer(course), category: 'Paid', url: absolute('/course') },
})

export const faqData = (items: readonly { questionFa: string; answerFa: string }[]): Thing => ({
  '@type': 'FAQPage',
  mainEntity: items.map(({ questionFa, answerFa }) => ({
    '@type': 'Question',
    name: questionFa,
    acceptedAnswer: { '@type': 'Answer', text: answerFa },
  })),
})
