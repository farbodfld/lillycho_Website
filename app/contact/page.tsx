import { contact, copy } from '@/data/site'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta({
  path: '/contact',
  title: 'تماس با ما',
  description: 'راه‌های تماس با لی‌لی‌چو: تلفن، واتساپ، اینستاگرام، تلگرام و بله، برای سوال، سفارش و پیگیری.',
})

/** Exactly the channels the live site lists, in the order it lists them. */
const CHANNELS = [
  { labelFa: 'اینستاگرام', value: contact.instagram.handle, href: contact.instagram.url },
  { labelFa: 'واتساپ', value: contact.phone, href: contact.whatsapp.url },
  { labelFa: 'تلگرام', value: contact.telegram.handle, href: contact.telegram.url },
  { labelFa: 'بله', value: contact.bale.handle, href: contact.bale.url },
  { labelFa: 'تلفن', value: contact.phone, href: `tel:+${contact.phoneIntl}` },
] as const

export default function ContactPage() {
  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-4xl text-strong md:text-5xl">با ما در ارتباط باش</h1>
        <p className="mt-5 text-base leading-loose text-body">{copy.contactLead}</p>

        <ul className="mt-12 divide-y divide-line border-y border-line">
          {CHANNELS.map((channel) => (
            <li key={channel.labelFa}>
              <a
                href={channel.href}
                target={channel.href.startsWith('tel:') ? undefined : '_blank'}
                rel="noopener noreferrer"
                className="flex min-h-16 items-center justify-between gap-4 py-4 text-base transition-colors hover:text-strong"
              >
                <span className="text-body">{channel.labelFa}</span>
                <span className="text-brand" dir={channel.labelFa === 'تلفن' ? 'rtl' : 'ltr'}>
                  {channel.value}
                </span>
              </a>
            </li>
          ))}
        </ul>

        <p className="mt-10 text-base leading-loose text-body">{copy.contactFollowUp}</p>
        <p className="mt-4 text-sm text-soft">پیام‌هاتون در اولین فرصت بررسی و پاسخ داده می‌شن.</p>
      </div>
    </div>
  )
}
