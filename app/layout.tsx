import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { site } from '@/data/site'
import { CartProvider } from '@/context/CartContext'
import { SmoothScroll } from '@/components/SmoothScroll'
import { SiteHeader } from '@/components/SiteHeader'
import { SiteFooter } from '@/components/SiteFooter'
import { CartDrawer } from '@/components/CartDrawer'
import { PersistentCta } from '@/components/PersistentCta'
import { isDemo } from '@/lib/app-env'
import './globals.css'

/**
 * All three faces are self-hosted from public/fonts (see `npm run fonts`).
 * The audience is inside Iran, where external font CDNs are unreliable, so the
 * page never reaches out to Google Fonts at runtime.
 */
const vazirmatn = localFont({
  src: '../public/fonts/Vazirmatn-Variable.woff2',
  variable: '--font-vazirmatn',
  weight: '100 900',
  display: 'swap',
  preload: true,
})

const estedad = localFont({
  src: '../public/fonts/Estedad-Variable.woff2',
  variable: '--font-estedad',
  weight: '100 900',
  display: 'swap',
  preload: true,
})

/** Latin only — the word "Lillycho" and nothing else. */
const cormorant = localFont({
  src: '../public/fonts/CormorantGaramond-Variable.woff2',
  variable: '--font-cormorant',
  weight: '300 700',
  display: 'swap',
  preload: false,
})

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.nameFa} | ${site.taglineFa}`,
    template: `%s | ${site.nameFa}`,
  },
  description: site.descriptionFa,
  openGraph: {
    title: `${site.nameFa} | ${site.taglineFa}`,
    description: site.descriptionFa,
    locale: 'fa_IR',
    type: 'website',
  },
}

export const viewport: Viewport = {
  themeColor: '#421C59',
  width: 'device-width',
  initialScale: 1,
  // Never block zoom.
  maximumScale: 5,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${vazirmatn.variable} ${estedad.variable} ${cormorant.variable}`}
    >
      <head>
        {/*
          The hero's first frame is the largest thing on screen, so it is
          preloaded rather than discovered once React has mounted. `media` picks
          the right sequence at parse time — without it the phone downloads the
          1600px desktop frame before any JS has run.
        */}
        <link
          rel="preload"
          as="image"
          href="/hero/mobile/frame_0001.webp"
          media="(max-width: 767px)"
          fetchPriority="high"
        />
        <link
          rel="preload"
          as="image"
          href="/hero/desktop/frame_0001.webp"
          media="(min-width: 768px)"
          fetchPriority="high"
        />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:start-4 focus:z-50 focus:bg-cream focus:px-4 focus:py-3 focus:text-ink focus:no-underline"
        >
          رفتن به محتوای اصلی
        </a>
        <CartProvider>
          <SmoothScroll />
          <SiteHeader />
          <main id="main">{children}</main>
          <SiteFooter />
          <CartDrawer />
          <PersistentCta />
          {isDemo() && (
            <p className="pointer-events-none fixed start-3 bottom-3 z-30 bg-ink/85 px-2.5 py-1 text-2xs text-gold">
              نسخه‌ی نمایشی
            </p>
          )}
        </CartProvider>
      </body>
    </html>
  )
}
