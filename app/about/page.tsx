import { copy } from '@/data/site'
import { HowItsMade } from '@/components/HowItsMade'
import { pageMeta } from '@/lib/seo'

export const metadata = pageMeta({
  path: '/about',
  title: 'درباره ما',
  description: copy.about[0],
})

export default function AboutPage() {
  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-4xl leading-tight text-strong md:text-6xl">
          {copy.welcome}
        </h1>
        {copy.about.map((line, i) => (
          <p key={line} className={i === 0 ? 'mt-10 font-display text-2xl leading-[1.6] text-strong' : 'mt-6 leading-[2]'}>
            {line}
          </p>
        ))}
        <p className="mt-8 font-semibold text-brand">{copy.thanks}</p>
      </div>
      <HowItsMade />
    </div>
  )
}
