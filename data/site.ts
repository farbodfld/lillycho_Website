/**
 * Everything about the brand that is not a product.
 *
 * All Persian copy here is either verbatim from lillycho.ir or from the order
 * policy the brand uses in Instagram DMs. Nothing is invented — anything that
 * could not be verified is marked TODO.
 */

import { formatDays, type DayRange } from '@/lib/format'

export const site = {
  nameFa: 'لی‌لی‌چو',
  nameLatin: 'Lillycho',
  /** The brand's core differentiator, and the hero headline. */
  taglineFa: 'اولین تولیدکننده کریستال خوراکی ایران',
  descriptionFa: 'تولید شکلات‌های دست‌ساز و کریستال کندی',
  lockup: 'Lillycho | Made with love',
  url: 'https://lillycho.ir',
} as const

/** The menu after the categories, which come from the panel (app/layout.tsx). */
export const nav = [
  { href: '/#gifts', labelFa: 'هدیه‌ها' },
  { href: '/custom-order', labelFa: 'سفارش اختصاصی' },
  { href: '/course', labelFa: 'دوره آنلاین' },
  { href: '/about', labelFa: 'درباره ما' },
] as const

/** Small print: linked at the bottom of every page. */
export const legalNav = [
  { href: '/faq', labelFa: 'سوال‌های پرتکرار' },
  { href: '/shipping', labelFa: 'ارسال و لغو سفارش' },
  { href: '/guides/edible-crystal', labelFa: 'کریستال خوراکی چیه؟' },
  { href: '/guides/crystal-storage', labelFa: 'نگهداری کریستال' },
  { href: '/terms', labelFa: 'شرایط استفاده' },
  { href: '/privacy', labelFa: 'حریم خصوصی' },
] as const

/** What the first categories were called when the shop was set up. */
export const categoryMeta = {
  crystals: {
    labelFa: 'کریستال‌ها',
    leadFa: 'کریستال خوراکی، دست‌ساز و شفاف، در طعم‌هایی که هر کدوم رنگ خودشون رو دارن.',
  },
  chocolates: {
    labelFa: 'شکلات‌ها',
    leadFa: 'شکلات دست‌ساز، با مغز آجیل درجه یک و بسته‌بندی‌ای که خودش هدیه‌ست.',
  },
  courses: {
    labelFa: 'دوره‌های آنلاین',
    leadFa: 'همون چیزی که ما بلدیم، قدم به قدم یادت می‌دیم.',
  },
} as const

/** Real channels, verbatim from lillycho.ir/تماس-با-ما. */
export const contact = {
  phone: '۰۹۲۰۲۸۳۶۳۰۶',
  phoneRaw: '09202836306',
  /** E.164 without the plus, for wa.me and tel: links. */
  phoneIntl: '989202836306',
  instagram: { handle: '@lillycho_', url: 'https://instagram.com/lillycho_' },
  telegram: { handle: 't.me/lillycho', url: 'https://t.me/lillycho' },
  whatsapp: { handle: 'wa.me/989202836306', url: 'https://wa.me/989202836306' },
  bale: { handle: 'ble.ir/lillycho', url: 'https://ble.ir/lillycho' },
} as const

/** Verbatim brand copy from lillycho.ir. Do not rewrite — this is the voice. */
export const copy = {
  /** Under the headline on the home page. */
  heroLine: 'شکلات و کریستال دست‌ساز، برای هدیه‌ای که یادش بمونه',
  welcome: 'به لی‌لی‌چو خوش اومدی 💜✨',
  about: [
    'لی‌لی‌چو جاییه برای عاشقان طعم‌های خاص، جزئیات ظریف و چیزهایی که با عشق ساخته می‌شن.',
    'ما در لی‌لی‌چو با تمرکز روی شکلات‌های دست‌ساز، خوراکی‌های خاص و کریستال کندی تلاش می‌کنیم محصولاتی خلق کنیم که فقط خوشمزه نباشن؛ بلکه ظاهر، کیفیت و تجربه‌ای متفاوت داشته باشن.',
    'هر محصول با دقت و وسواس آماده می‌شه؛ از انتخاب مواد اولیه و ترکیب طعم‌ها گرفته تا بسته‌بندی و آماده‌سازی سفارش. برای ما مهمه چیزی که به دستتون می‌رسه، همون چیزی باشه که با دیدنش ذوق می‌کنید.',
    'لی‌لی‌چو فقط یک فروشگاه نیست؛ بخشی از عشق ما به ساختن، خلاقیت و تجربه کردن طعم‌های جدیده.',
  ],
  thanks: 'ممنونیم که لی‌لی‌چو رو برای شیرین‌تر کردن لحظه‌هاتون انتخاب می‌کنید. 🤍',
  contactLead:
    'اگر درباره محصولات، ثبت سفارش، ارسال، نحوه نگهداری یا هر موضوع دیگه‌ای سوالی دارید، خوشحال می‌شیم باهامون در ارتباط باشید.',
  contactFollowUp:
    'اگر برای پیگیری سفارش پیام می‌دهید، لطفاً نام و شماره سفارش رو هم ارسال کنید تا سریع‌تر بتونیم راهنماییتون کنیم.',
  copyright:
    'تمامی حقوق مادی و معنوی این وب‌سایت و محتوای آن متعلق به فروشگاه لی‌لی‌چو است و هرگونه کپی‌برداری، استفاده یا بازنشر محتوا بدون کسب اجازه، مجاز نمی‌باشد.',
  copyrightYear: '۱۴۰۵',
} as const

/** How long orders take, from the panel (lib/settings.ts). */
interface OrderDays {
  ready: DayRange
  custom: DayRange
}

/** The one sentence about how long an order takes. */
export const leadTimeFa = ({ ready, custom }: OrderDays) =>
  `سفارش‌های آماده توی ${formatDays(ready)} ارسال می‌شن. سفارش‌های اختصاصی حداقل ${formatDays(custom)} زمان می‌برن، چون از صفر برای خودت ساخته می‌شن.`

/** The one rule about when to pay. */
export const READY_PAID_FA = 'محصولات آماده رو موقع ثبت سفارش پرداخت می‌کنی.'

export const CANCELLATION_FA = 'اگر بعد از شروع تولید سفارش رو لغو کنی، ۴۰٪ مبلغ عودت داده می‌شه.'

/** The order policy, as friendly reassurance rather than fine print. */
export const orderPolicy = (days: OrderDays) => [
  {
    titleFa: 'زمان ارسال',
    bodyFa: leadTimeFa(days),
  },
  {
    titleFa: 'پرداخت',
    bodyFa: `${READY_PAID_FA} سفارش‌های اختصاصی بعد از هماهنگی پرداخت می‌شن: اول با هم جزئیات رو نهایی می‌کنیم، بعد پرداخت می‌کنی و تولید شروع می‌شه.`,
  },
  {
    titleFa: 'دست‌ساز یعنی یکتا',
    bodyFa:
      'همه‌چیز با دست ساخته می‌شه، پس ممکنه جزئیات هر سفارش کمی با عکس فرق داشته باشه. همین تفاوت‌های کوچیک، هر باکس رو مال خودت می‌کنه.',
  },
  {
    titleFa: 'ارسال',
    bodyFa:
      'ارسال با تیپاکس یا اسنپ انجام می‌شه و هزینه‌ش بر عهده‌ی خودته. به سراسر ایران می‌فرستیم.',
  },
  {
    titleFa: 'لغو سفارش',
    bodyFa: CANCELLATION_FA,
  },
]

/**
 * FAQ. The storage answers are condensed from the brand's own product copy on
 * lillycho.ir; the rest restate the order policy above.
 */
export const faq = (days: OrderDays) => [
  {
    questionFa: 'کریستال خوراکی رو چطور نگه دارم؟',
    answerFa:
      'در دمای محیط، جای خشک و خنک، دور از نور مستقیم خورشید و رطوبت. بعد از باز کردن بسته، توی یه ظرف کاملاً خشک و دربسته نگهش دار تا نرم و چسبناک نشه. یخچال و فریزر توصیه نمی‌شه؛ تغییر دما باعث می‌شه رطوبت بگیره و تردی و شفافیتش کم بشه.',
  },
  {
    questionFa: 'کریستال‌ها موقع رسیدن کمی مرطوب بودن، مشکلی پیش اومده؟',
    answerFa:
      'نه، طبیعیه. به‌دلیل تغییرات دما و شرایط حمل‌ونقل ممکنه کریستال‌ها توی مسیر کمی عرق کنن. بسته رو که گرفتی، کریستال‌ها رو از کیسه دربیار و مدتی توی محیط خشک و خنک بذار تا رطوبت سطحی‌شون برطرف بشه.',
  },
  {
    questionFa: 'سفارشم چند روزه ارسال می‌شه؟',
    answerFa: leadTimeFa(days),
  },
  {
    questionFa: 'چطور سفارش بدم؟',
    answerFa:
      'محصول آماده رو به سبد اضافه کن، مشخصات و آدرست رو بنویس و همون‌جا پرداخت کن. برای سفارش اختصاصی، فرم سفارش اختصاصی رو پر کن تا دقیقاً بدونیم چی می‌خوای.',
  },
  {
    questionFa: 'کِی باید پرداخت کنم؟',
    answerFa: `${READY_PAID_FA} سفارش اختصاصی رو بعد از اینکه جزئیاتش رو با هم هماهنگ کردیم.`,
  },
  {
    questionFa: 'به شهرستان هم ارسال می‌کنید؟',
    answerFa: 'بله، به سراسر ایران. ارسال با تیپاکس یا اسنپ و هزینه‌ش بر عهده‌ی مشتریه.',
  },
  {
    questionFa: 'یه طعم که می‌خواستم ناموجوده، چیکار کنم؟',
    answerFa:
      'روی همون محصول دکمه «خبرم کن» رو بزن و شماره یا ایمیلت رو بذار تا وقتی موجود شد خبرت کنیم. طعم‌ها به‌صورت دوره‌ای ساخته می‌شن و برمی‌گردن.',
  },
]

/** The multi-step custom order builder. Occasions the brand actually gets asked for. */
export const customOrderOccasions = [
  'تولد',
  'سالگرد',
  'هدیه',
  'مراسم',
  'شرکتی',
  'سایر',
] as const

export const chocolateTypes = ['تلخ', 'شیری', 'سفید', 'رنگی'] as const

export const shippingMethods = ['تیپاکس', 'اسنپ'] as const
