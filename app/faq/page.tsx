import { faq, orderPolicy } from '@/data/site'
import { getOrderDays } from '@/lib/settings'
import { Accordion } from '@/components/ui/Accordion'
import { faqData, pageMeta } from '@/lib/seo'
import { StructuredData } from '@/components/StructuredData'

/** Saving the days in the panel refreshes this page; this is the safety net. */
export const revalidate = 300

export const metadata = pageMeta({
  path: '/faq',
  title: 'سوال‌های پرتکرار',
  description: 'جواب سوال‌هایی که بیشتر ازمون می‌پرسن: ارسال، پرداخت، سفارش اختصاصی و نگهداری کریستال خوراکی.',
})

export default async function FaqPage() {
  const days = await getOrderDays()
  return (
    <div className="px-6 pt-16 pb-24 sm:px-10">
      <StructuredData things={[faqData(faq(days))]} />
      <div className="mx-auto max-w-3xl">
        <h1 className="font-display text-4xl text-strong md:text-5xl">سوال‌های پرتکرار</h1>
        <p className="mt-4 text-base leading-loose text-body">
          هر چیزی که معمولاً توی دایرکت ازمون می‌پرسید، یکجا.
        </p>

        <Accordion items={faq(days)} className="mt-10" />

        <section aria-labelledby="policy-heading" className="mt-20">
          <h2 id="policy-heading" className="font-display text-2xl text-strong">
            شرایط سفارش
          </h2>
          <dl className="mt-8 space-y-8">
            {orderPolicy(days).map((item) => (
              <div key={item.titleFa}>
                <dt className="text-base text-brand">{item.titleFa}</dt>
                <dd className="mt-2 text-base leading-loose text-body">{item.bodyFa}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  )
}
