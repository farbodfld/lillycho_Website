import { ButtonLink } from '@/components/ui/Button'

/** The way into the custom order form. */
export function CustomOrderInvite() {
  return (
    <section
      aria-labelledby="custom-heading"
      className="arrive flex flex-col items-start rounded-card bg-gold px-5.5 py-7.5 text-plum lg:rounded-[2rem] lg:px-11 lg:py-12"
    >
      <h2 id="custom-heading" className="font-display text-[1.6875rem] leading-[1.45] text-balance lg:text-[2.375rem]">
        چیزی توی ذهنته که توی سایت نیست؟
      </h2>
      <p className="mt-2.5 mb-4.5 max-w-md lg:mt-3.5 lg:mb-7">
        بگو برای چه مناسبتیه، چه طعمی دوست داری و کِی می‌خوایش. بقیه‌ش با ما.
      </p>
      <ButtonLink href="/custom-order" size="lg" className="mt-auto bg-plum hover:bg-violet">
        شروع سفارش اختصاصی
      </ButtonLink>
    </section>
  )
}
