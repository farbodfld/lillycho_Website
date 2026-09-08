/**
 * Movement ten: the questions people actually ask in the DMs.
 *
 * Entrance: `rise`.
 */

import { faq } from '@/data/site'
import { Reveal } from '@/components/Reveal'
import { Accordion } from '@/components/ui/Accordion'
import { ButtonLink } from '@/components/ui/Button'

export function FaqSection() {
  return (
    <Reveal
      type="rise"
      aria-labelledby="faq-heading"
      className="bg-ink px-6 py-28 sm:px-10 md:py-36"
    >
      <div className="mx-auto max-w-3xl">
        <h2 data-reveal id="faq-heading" className="font-display text-4xl text-cream md:text-5xl">
          سوال‌های پرتکرار
        </h2>
        <div data-reveal className="mt-10">
          <Accordion items={faq.slice(0, 5)} />
        </div>
        <div data-reveal className="mt-10">
          <ButtonLink href="/faq" variant="quiet">
            همه‌ی سوال‌ها و شرایط سفارش
          </ButtonLink>
        </div>
      </div>
    </Reveal>
  )
}
