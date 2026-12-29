import Link from 'next/link'
import { copy, site } from '@/data/site'
import { HeroFilm } from './HeroFilm'

/**
 * The first screen. The headline, the line under it and both buttons are in the
 * HTML and visible at once; scrolling plays the film behind them. The layout is
 * in globals.css, because it has to be right before any script runs.
 */
export function Hero() {
  return (
    <section id="hero" aria-labelledby="hero-heading" className="hero">
      <div className="hero-stage">
        <HeroFilm />
        <div className="hero-shade" aria-hidden />

        <div className="hero-copy">
          <div className="hero-words">
            <h1 id="hero-heading" className="font-display text-cream">
              {site.taglineFa}
            </h1>
            <p className="text-cream">{copy.heroLine}</p>
          </div>
          <div className="hero-actions">
            <Link href="/category/chocolates" className="bg-gold font-bold text-ink hover:bg-[#eecb85]">
              دیدن محصولات
            </Link>
            <Link href="/custom-order" className="border border-cream font-medium text-cream hover:bg-cream/10">
              سفارش اختصاصی
            </Link>
          </div>
        </div>

        <p className="hero-cue" aria-hidden>
          اسکرول کن
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 5v14M6 13l6 6 6-6" />
          </svg>
        </p>
      </div>
    </section>
  )
}
