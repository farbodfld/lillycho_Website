import { faq } from '@/data/site'
import { Accordion } from '@/components/ui/Accordion'
import { ButtonLink } from '@/components/ui/Button'

/** What people ask before they buy: how long, how to store it, where to. */
const QUESTIONS = ['سفارشم چند روزه آماده می‌شه؟', 'کریستال خوراکی رو چطور نگه دارم؟', 'به شهرستان هم ارسال می‌کنید؟']

export function FaqSection() {
  const items = QUESTIONS.flatMap((question) => faq.filter((item) => item.questionFa === question))
  return (
    <section aria-labelledby="faq-heading" className="wrap pt-12 lg:pt-22">
      <div className="arrive lg:max-w-3xl">
        <h2 id="faq-heading" className="section-title mb-2">
          قبل از خرید بدونی
        </h2>
        <Accordion items={items} />
        <ButtonLink href="/faq" variant="quiet" className="mt-3 px-0">
          همه‌ی سوال‌ها
        </ButtonLink>
      </div>
    </section>
  )
}
