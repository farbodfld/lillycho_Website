/**
 * The brand story, in the brand's own words.
 *
 * Every paragraph here is verbatim from lillycho.ir/درباره-ما. The founder's
 * name is not published anywhere on the live site, so it is not asserted here
 * either — see the TODO below.
 */

import { copy } from '@/data/site'
import { Reveal } from '@/components/Reveal'

export function AboutStory() {
  return (
    <Reveal type="unveil" selector="[data-line]" className="mx-auto mt-14 max-w-3xl">
      {copy.about.map((line, i) => (
        <p
          key={line}
          data-line
          className={
            i === 0
              ? 'font-display text-2xl leading-[1.6] text-cream md:text-3xl'
              : 'mt-7 text-base leading-[2] text-mauve md:text-lg'
          }
        >
          {line}
        </p>
      ))}

      <div data-line className="mt-12 h-px w-full rule-gold" aria-hidden />

      <p data-line className="mt-8 text-base leading-loose text-blush">
        {copy.thanks}
      </p>

      {/* TODO: the founder's story. The founder's name appears nowhere on
          lillycho.ir, so it is not published here. Confirm it with the brand,
          then write this section with their own words. */}
    </Reveal>
  )
}
