import { contact } from '@/data/site'
import { isDemo } from '@/lib/app-env'

export interface PolicySection {
  titleFa: string
  /** Paragraphs, or one list. */
  bodyFa: readonly string[]
  list?: boolean
}

/** The layout of the privacy and terms pages. */
export function PolicyPage({
  titleFa,
  leadFa,
  demoFa,
  sections,
  updatedFa,
}: {
  titleFa: string
  leadFa: string
  /** Said only while the site is the demo. */
  demoFa: string
  sections: readonly PolicySection[]
  updatedFa: string
}) {
  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-4xl text-cream md:text-5xl">{titleFa}</h1>
        <p className="mt-4 text-base leading-loose text-mauve">{leadFa}</p>

        {isDemo() && (
          <p className="mt-8 border-s-2 border-gold ps-4 text-base leading-loose text-cream">
            {demoFa}
          </p>
        )}

        {sections.map((section) => (
          <section key={section.titleFa} className="mt-12">
            <h2 className="font-display text-xl text-gold">{section.titleFa}</h2>
            {section.list ? (
              <ul className="mt-3 space-y-3">
                {section.bodyFa.map((item) => (
                  <li key={item} className="flex gap-3 text-base leading-loose text-mauve">
                    <span className="mt-3 size-1.5 shrink-0 rotate-45 bg-gold" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              section.bodyFa.map((text) => (
                <p key={text} className="mt-3 text-base leading-loose text-mauve">
                  {text}
                </p>
              ))
            )}
          </section>
        ))}

        <p className="mt-12 border-t border-lilac/15 pt-6 text-base leading-loose text-mauve">
          سوالی داری؟{' '}
          <a
            href={contact.whatsapp.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-gold underline underline-offset-4"
          >
            توی واتساپ بهمون پیام بده
          </a>
        </p>
        <p className="mt-2 text-2xs text-lilac">آخرین تغییر: {updatedFa}</p>
      </div>
    </div>
  )
}
