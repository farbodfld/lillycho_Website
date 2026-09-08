import { ButtonLink } from '@/components/ui/Button'

export default function NotFound() {
  return (
    <div className="grid min-h-[60svh] place-items-center px-6 py-24 text-center">
      <div>
        <p className="font-latin text-5xl text-gold">۴۰۴</p>
        <h1 className="font-display mt-5 text-3xl text-cream">این صفحه پیدا نشد</h1>
        <p className="mt-3 text-base text-mauve">
          شاید لینک عوض شده باشه. از اینجا می‌تونی ادامه بدی.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/">صفحه اصلی</ButtonLink>
          <ButtonLink href="/category/crystals" variant="secondary">
            کریستال‌ها
          </ButtonLink>
        </div>
      </div>
    </div>
  )
}
