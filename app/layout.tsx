import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { nav, site } from '@/data/site'
import { getCategories } from '@/lib/catalog'
import { CartProvider } from '@/context/CartContext'
import { SiteHeader } from '@/components/SiteHeader'
import { SiteFooter } from '@/components/SiteFooter'
import { LazyCartDrawer } from '@/components/LazyCartDrawer'
import { isDemo } from '@/lib/app-env'
import { SITE_URL } from '@/lib/seo'
import './globals.css'

/**
 * Both faces are self-hosted from public/fonts (see `npm run fonts`).
 * The audience is inside Iran, where external font CDNs are unreliable, so the
 * page never reaches out to Google Fonts at runtime.
 */
const vazirmatn = localFont({
  src: '../public/fonts/Vazirmatn.woff2',
  variable: '--font-vazirmatn',
  weight: '400 700',
  display: 'swap',
  preload: true,
})

const estedad = localFont({
  src: '../public/fonts/Estedad.woff2',
  variable: '--font-estedad',
  weight: '800',
  display: 'swap',
  preload: true,
})

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${site.nameFa} | ${site.taglineFa}`,
    template: `%s | ${site.nameFa}`,
  },
  description: site.descriptionFa,
}

export const viewport: Viewport = {
  themeColor: '#2A1240',
  width: 'device-width',
  initialScale: 1,
  // Never block zoom.
  maximumScale: 5,
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const categories = await getCategories()
  // Courses have a page of their own instead of a list.
  const menu = [
    ...categories
      .filter(({ slug }) => slug !== 'courses')
      .map(({ slug, nameFa }) => ({ href: `/category/${slug}`, labelFa: nameFa, isCategory: true })),
    ...nav.filter(({ href }) => href !== '/course' || categories.some(({ slug }) => slug === 'courses')),
  ]
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${vazirmatn.variable} ${estedad.variable}`}
    >
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:start-4 focus:z-50 focus:rounded-full focus:bg-white focus:px-5 focus:py-3 focus:text-plum focus:no-underline"
        >
          رفتن به محتوای اصلی
        </a>
        <CartProvider>
          <SiteHeader menu={menu} />
          <main id="main">{children}</main>
          <SiteFooter />
          <LazyCartDrawer />
          {isDemo() && (
            <p className="demo-badge pointer-events-none fixed start-3 z-30 rounded-full bg-ink/85 px-3 py-1 text-2xs text-gold">
              نسخه‌ی نمایشی
            </p>
          )}
        </CartProvider>
      </body>
    </html>
  )
}
