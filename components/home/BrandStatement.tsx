import { copy } from '@/data/site'
import { Reveal } from '@/components/Reveal'
import films from '@/public/hero/manifest.json'

/**
 * Movement two. Right-aligned, because this is RTL and the reading origin is
 * the right edge — the text sits where the eye already is, and the left two
 * fifths stay empty so the hero's colour keeps breathing underneath.
 *
 * Entrance: `unveil`, a wipe from below. Nothing else on the page uses it.
 */
export function BrandStatement() {
  return (
    <Reveal
      type="unveil"
      selector="[data-line]"
      aria-labelledby="brand-statement-heading"
      /* It begins in the colour the film ends on, and is dark again before the
         words start. */
      style={{
        backgroundImage: `linear-gradient(to bottom, ${films.tall.edge} 0%, var(--color-orchid) 6rem, var(--color-plum) 68%)`,
      }}
      className="px-6 py-28 sm:px-10 md:py-40"
    >
      <div className="me-auto max-w-2xl md:ms-[8vw] md:max-w-[46vw]">
        <p data-line className="text-2xl text-petal sm:text-3xl">
          {copy.welcome}
        </p>
        <h2 id="brand-statement-heading" className="sr-only">
          درباره لی‌لی‌چو
        </h2>
        {copy.about.map((line, i) => (
          <p
            key={line}
            data-line
            className={
              i === 0
                ? 'font-display mt-8 text-2xl leading-[1.55] text-cream sm:text-3xl md:text-4xl'
                : 'mt-6 text-base leading-[2] text-mauve sm:text-lg'
            }
          >
            {line}
          </p>
        ))}
      </div>
    </Reveal>
  )
}
