import Link from 'next/link'
import { contact, copy, legalNav, nav, site } from '@/data/site'

/** The channels the brand actually answers on, in the order it lists them. */
const CHANNELS = [
  { label: 'اینستاگرام', value: contact.instagram.handle, href: contact.instagram.url },
  { label: 'واتساپ', value: contact.phone, href: contact.whatsapp.url },
  { label: 'تلگرام', value: contact.telegram.handle, href: contact.telegram.url },
  { label: 'بله', value: contact.bale.handle, href: contact.bale.url },
] as const

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-ink">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid gap-12 md:grid-cols-[1.2fr_1fr_1fr]">
          <div>
            <p className="font-latin text-3xl text-cream">{site.nameLatin}</p>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-mauve">{copy.thanks}</p>
          </div>

          <nav aria-labelledby="footer-nav-heading">
            <h2 id="footer-nav-heading" className="font-display text-sm text-cream">
              فروشگاه
            </h2>
            <ul className="mt-4 space-y-1">
              {nav.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex min-h-11 items-center text-sm text-mauve transition-colors hover:text-cream"
                  >
                    {item.labelFa}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <h2 className="font-display text-sm text-cream">در ارتباط باش</h2>
            <ul className="mt-4 space-y-1">
              {CHANNELS.map((channel) => (
                <li key={channel.label}>
                  <a
                    href={channel.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 text-sm text-mauve transition-colors hover:text-cream"
                  >
                    <span className="text-lilac">{channel.label}</span>
                    <span dir="ltr">{channel.value}</span>
                  </a>
                </li>
              ))}
              <li>
                <a
                  href={`tel:+${contact.phoneIntl}`}
                  className="inline-flex min-h-11 items-center gap-2 text-sm text-mauve transition-colors hover:text-cream"
                >
                  <span className="text-lilac">تلفن</span>
                  <span>{contact.phone}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-14 h-px w-full rule-gold" aria-hidden />

        <nav aria-label="قوانین و راهنما" className="mt-4">
          <ul className="flex flex-wrap gap-x-7">
            {legalNav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="inline-flex min-h-11 items-center text-sm text-mauve transition-colors hover:text-cream"
                >
                  {item.labelFa}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-4 flex flex-col gap-3 text-2xs text-lilac sm:flex-row sm:items-baseline sm:justify-between">
          <p className="max-w-2xl leading-relaxed">{copy.copyright}</p>
          <p className="shrink-0 font-latin tracking-widest text-mauve">{site.lockup}</p>
        </div>
        <p className="mt-2 text-2xs text-lilac">
          © {copy.copyrightYear} {site.nameFa} — تمامی حقوق محفوظ است.
        </p>
      </div>
    </footer>
  )
}
