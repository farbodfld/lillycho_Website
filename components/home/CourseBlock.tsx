import Image from 'next/image'
import type { Product } from '@/lib/catalog-types'
import { formatToman } from '@/lib/format'
import { ButtonLink } from '@/components/ui/Button'

export function CourseBlock({ course }: { course: Product }) {
  const photo = course.photos[0]
  return (
    <section
      aria-labelledby="course-heading"
      className="arrive flex flex-col overflow-hidden rounded-card bg-lavender lg:flex-row-reverse lg:rounded-[2rem]"
    >
      {photo && (
        <div className="relative h-57.5 lg:h-auto lg:min-h-90 lg:flex-1">
          <Image
            src={photo.url}
            alt="پوستر دوره آنلاین کریستال خوراکی"
            fill
            sizes="(max-width: 1024px) 92vw, 310px"
            className="object-cover object-right"
          />
        </div>
      )}
      <div className="flex flex-col items-start px-5.5 pt-5 pb-6.5 text-plum lg:flex-1 lg:px-8 lg:py-10">
        <h2 id="course-heading" className="font-display text-[1.4375rem] leading-normal lg:text-[1.6875rem]">
          کریستال خوراکی رو یاد بگیر و باهاش کار راه بنداز
        </h2>
        <div className="mt-3.5 flex w-full items-center justify-between gap-3 lg:flex-1 lg:flex-col lg:items-start">
          <p className="text-[1.0625rem] font-bold text-violet lg:text-lg">{formatToman(course.priceToman)}</p>
          <ButtonLink href="/course">دیدن دوره</ButtonLink>
        </div>
      </div>
    </section>
  )
}
