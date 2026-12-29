import Link from 'next/link'
import { contact, copy, legalNav, site } from '@/data/site'

/** The channels the brand answers on, in the order it lists them. */
const CHANNELS = [
  { label: 'اینستاگرام', value: contact.instagram.handle, href: contact.instagram.url },
  { label: 'واتساپ', value: contact.phone, href: contact.whatsapp.url },
  { label: 'تلگرام', value: contact.telegram.handle, href: contact.telegram.url },
  { label: 'بله', value: contact.bale.handle, href: contact.bale.url },
] as const

const LINK = 'inline-flex min-h-11 items-center gap-2 text-sm transition-colors hover:text-strong'

export function SiteFooter() {
  return (
    <footer className="later [--tall:51rem] lg:[--tall:30rem] on-dark mt-16 lg:mt-24">
      <div className="wrap py-10 text-center lg:py-14 lg:text-start">
        <div className="flex flex-col items-center gap-6 lg:flex-row lg:justify-between lg:gap-10">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small vector needs no optimiser */}
          <img src="/brand/logo-white.svg" alt="لوگوی لی‌لی‌چو" width={496} height={491} loading="lazy" className="h-auto w-[9.375rem] lg:w-[10.625rem]" />
          <p className="max-w-md flex-1 text-strong">{copy.thanks}</p>
          <ul className="grid grid-cols-2 gap-x-8 lg:grid-cols-1">
            <li>
              <a href={`tel:+${contact.phoneIntl}`} className={LINK}>
                <span className="text-soft">تلفن</span> {contact.phone}
              </a>
            </li>
            {CHANNELS.map((channel) => (
              <li key={channel.label}>
                <a href={channel.href} target="_blank" rel="noopener noreferrer" className={LINK}>
                  <span className="text-soft">{channel.label}</span>
                  <span dir="ltr">{channel.value}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>

        <nav aria-label="قوانین و راهنما" className="mt-8 border-t border-line pt-3">
          <ul className="flex flex-wrap justify-center gap-x-7 lg:justify-start">
            {[...legalNav, { href: '/contact', labelFa: 'تماس با ما' }].map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={LINK}>
                  {item.labelFa}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="mt-3 text-2xs leading-relaxed text-soft">{copy.copyright}</p>
        <p className="mt-1 text-2xs text-soft">
          © {copy.copyrightYear} {site.nameFa}
        </p>
      </div>
    </footer>
  )
}
