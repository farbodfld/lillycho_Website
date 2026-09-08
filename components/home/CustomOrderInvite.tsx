/**
 * Movement nine: the invitation into the custom order builder.
 *
 * This is the piece that formalises what currently happens in Instagram DMs, so
 * it gets a full-bleed moment of its own rather than a link in a list.
 *
 * Entrance: `from-end`.
 */

import { Reveal } from '@/components/Reveal'
import { ButtonLink } from '@/components/ui/Button'

export function CustomOrderInvite() {
  return (
    <Reveal
      type="from-end"
      aria-labelledby="custom-heading"
      className="relative overflow-hidden bg-violet px-6 py-28 sm:px-10 md:py-40"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            'radial-gradient(circle at 18% 120%, var(--color-rose) 0%, transparent 55%), radial-gradient(circle at 88% -20%, var(--color-grape) 0%, transparent 50%)',
        }}
      />
      <div className="relative mx-auto max-w-3xl">
        <h2
          data-reveal
          id="custom-heading"
          className="font-display text-4xl leading-tight text-cream md:text-6xl"
        >
          چیزی توی ذهنته که توی سایت نیست؟
        </h2>
        <p data-reveal className="mt-6 max-w-xl text-lg leading-loose text-blush">
          بگو برای چه مناسبتیه، چه طعمی دوست داری و کِی می‌خوایش. بقیه‌ش با ما.
        </p>
        <div data-reveal className="mt-10">
          <ButtonLink href="/custom-order" size="lg" variant="secondary">
            شروع سفارش اختصاصی
          </ButtonLink>
        </div>
      </div>
    </Reveal>
  )
}
