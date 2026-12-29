import type { ReactNode } from 'react'
import { breadcrumbs } from '@/lib/seo'
import { StructuredData } from '@/components/StructuredData'

/** A short text that answers what people ask about the products. The children are links to go on with. */
export function Guide({
  path,
  titleFa,
  leadFa,
  sections,
  children,
}: {
  path: string
  titleFa: string
  leadFa: string
  sections: readonly { titleFa: string; bodyFa: readonly string[] }[]
  children: ReactNode
}) {
  return (
    <article className="px-6 pt-16 pb-24 sm:px-10">
      <StructuredData things={[breadcrumbs([{ nameFa: titleFa, path }])]} />
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-4xl leading-tight text-strong md:text-5xl">{titleFa}</h1>
        <p className="mt-4 text-lg leading-loose">{leadFa}</p>
        {sections.map((section) => (
          <section key={section.titleFa} className="mt-10">
            <h2 className="font-display text-2xl text-strong">{section.titleFa}</h2>
            {section.bodyFa.map((text) => (
              <p key={text} className="mt-3 leading-loose">{text}</p>
            ))}
          </section>
        ))}
        <p className="mt-12 flex flex-wrap gap-x-8 border-t border-line pt-4 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:text-brand [&_a]:underline [&_a]:underline-offset-4">
          {children}
        </p>
      </div>
    </article>
  )
}
