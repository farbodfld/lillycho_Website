import Link from 'next/link'
import { Guide } from '@/components/Guide'
import { pageMeta } from '@/lib/seo'

const TITLE = 'نگهداری کریستال خوراکی'
const DESCRIPTION = 'کریستال خوراکی رو کجا بذاری که ترد و شفاف بمونه، چرا یخچال نه، و اگه توی راه عرق کرده بود چیکار کنی.'
const PATH = '/guides/crystal-storage'

export const metadata = pageMeta({ path: PATH, title: TITLE, description: DESCRIPTION })

/** The brand's own storage advice, from its product texts. Nothing is added to it. */
export default function StorageGuide() {
  return (
    <Guide
      path={PATH}
      titleFa={TITLE}
      leadFa="کریستال از شکره و رطوبت رو به خودش می‌گیره. خشک و خنک که باشه، ترد و شفاف می‌مونه."
      sections={[
        {
          titleFa: 'کجا بذارمش؟',
          bodyFa: [
            'در دمای محیط، جای خشک و خنک، دور از نور مستقیم خورشید و رطوبت.',
            'بعد از باز کردن بسته، توی یه ظرف کاملاً خشک و دربسته نگهش دار تا نرم و چسبناک نشه.',
          ],
        },
        {
          titleFa: 'چرا یخچال و فریزر نه؟',
          bodyFa: ['وقتی از یخچال درش میاری، تغییر دما باعث می‌شه رطوبت بگیره و تردی و شفافیتش کم بشه.'],
        },
        {
          titleFa: 'رسید و کمی مرطوب بود',
          bodyFa: [
            'طبیعیه. به‌خاطر تغییر دما توی مسیر ممکنه کریستال‌ها داخل بسته کمی عرق کنن.',
            'از کیسه درشون بیار و مدتی توی محیط خشک و خنک بذار تا رطوبت روشون برطرف بشه.',
          ],
        },
        {
          titleFa: 'جار کریستال ترش فرق داره',
          bodyFa: [
            'جار ترش سس داره و جاش توی یخچاله، برعکس بقیه‌ی کریستال‌ها.',
            'به محض رسیدن از بسته‌بندی درش بیار و ۱ تا ۲ ساعت توی یخچال بذار تا دوباره خودش رو بگیره. بعد از اون هم توی یخچال نگهش دار.',
          ],
        },
      ]}
    >
      <Link href="/guides/edible-crystal">کریستال خوراکی چیه؟</Link>
      <Link href="/category/crystals">دیدن کریستال‌ها</Link>
    </Guide>
  )
}
