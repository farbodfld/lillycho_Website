import Link from 'next/link'
import { Guide } from '@/components/Guide'
import { pageMeta } from '@/lib/seo'

const TITLE = 'کریستال خوراکی چیه؟'
const DESCRIPTION = 'کریستال خوراکی یا کریستال کندی از چی و چطور ساخته می‌شه، چه طعم‌هایی داره و چطور نگهش داری.'
const PATH = '/guides/edible-crystal'

export const metadata = pageMeta({ path: PATH, title: TITLE, description: DESCRIPTION })

/** Only what the shop already says about its crystals: components/HowItsMade.tsx and data/products.ts. */
export default function CrystalGuide() {
  return (
    <Guide
      path={PATH}
      titleFa={TITLE}
      leadFa="یه شیرینی دست‌ساز، شفاف و رنگی. بهش کریستال کندی هم می‌گن."
      sections={[
        {
          titleFa: 'از چی ساخته می‌شه؟',
          bodyFa: [
            'پایه‌ش شربت شکر و آبه که روی شعله به دمای دقیقی می‌رسه. بعد طعم و رنگ هر بچ جداگانه اضافه می‌شه.',
          ],
        },
        {
          titleFa: 'چطور ساخته می‌شه؟',
          bodyFa: [
            'کریستال‌ها توی محیط خشک و خنک آروم خشک می‌شن. این مرحله رو نمی‌شه عجله کرد، وگرنه کریستال کدر می‌شه.',
            'بعد دونه‌دونه بریده و کاتر زده می‌شن و می‌رن توی بسته‌بندی. چون کار دسته، ممکنه جزئیاتش کمی با عکس فرق داشته باشه.',
          ],
        },
        {
          titleFa: 'چه طعم‌هایی داره؟',
          bodyFa: [
            'از میوه‌ای‌ها مثل هندوانه، انبه، تمشک و انگور تا آدامس و تافی. رنگ هر کریستال مال طعم خودشه.',
            'اگه نمی‌دونی کدوم رو دوست داری، پک رنگین‌کمان هفت طعم رو یکجا داره.',
          ],
        },
        {
          titleFa: 'چطور نگهش دارم؟',
          bodyFa: ['در دمای محیط، جای خشک و خنک و دور از آفتاب. جار ترش فرق داره و جاش توی یخچاله.'],
        },
      ]}
    >
      <Link href="/guides/crystal-storage">راهنمای کامل نگهداری</Link>
      <Link href="/category/crystals">دیدن کریستال‌ها</Link>
    </Guide>
  )
}
