/**
 * Hand-authored mappings that the scraper cannot derive from lillycho.ir.
 *
 * Persian product slugs make ugly percent-encoded URLs, so every product gets a
 * stable Latin routing slug here. Jewel accents are assigned per flavour and are
 * a brand decision, not scraped data.
 */

/**
 * Jewel accents sampled from `assets/final_here_section_video.mp4`, then lifted
 * where needed so every one clears 3:1 against both dark grounds.
 * `node scripts/contrast.mjs` is the gate.
 */
export const JEWELS = {
  ruby: '#E23644',
  berry: '#D03A7C',
  rose: '#F0619B',
  tangerine: '#F57A23',
  amber: '#F5A623',
  citrus: '#E8C22A',
  leaf: '#5FA318',
  teal: '#1A8D97',
  indigo: '#5A6BD4',
  grape: '#9A54C6',
  caramel: '#C98A3E',
  cocoa: '#A87450',
  coconut: '#D6C39B',
} as const

export type JewelName = keyof typeof JEWELS

/** Persian source slug -> Latin routing slug + jewel accent. */
export const CATALOG: Record<string, { slug: string; accent: JewelName; rainbow?: true }> = {
  // کریستال ها
  'کریستال-هندونه': { slug: 'crystal-watermelon', accent: 'ruby' },
  'کریستال-انگور': { slug: 'crystal-grape', accent: 'grape' },
  'کریستال-انبه': { slug: 'crystal-mango', accent: 'amber' },
  'کریستال-هلو': { slug: 'crystal-peach', accent: 'rose' },
  'کریستال-لیمو': { slug: 'crystal-lemon', accent: 'citrus' },
  'کریستال-پرتقال': { slug: 'crystal-orange', accent: 'tangerine' },
  'کریستال-تمشک': { slug: 'crystal-raspberry', accent: 'berry' },
  'کریستال-توت-فرنگی': { slug: 'crystal-strawberry', accent: 'ruby' },
  'کریستال-بلوبری': { slug: 'crystal-blueberry', accent: 'indigo' },
  'کریستال-سیب-سبز': { slug: 'crystal-green-apple', accent: 'leaf' },
  'کریستال-پیناکولادا': { slug: 'crystal-pina-colada', accent: 'coconut' },
  'کریستال-کوکاکولا': { slug: 'crystal-cola', accent: 'cocoa' },
  'کریستال-لواشک': { slug: 'crystal-lavashak', accent: 'berry' },
  'کریستال-مربایی': { slug: 'crystal-jam', accent: 'ruby' },
  'کریستال-تافی': { slug: 'crystal-toffee', accent: 'caramel' },
  'کریستال-آدامس': { slug: 'crystal-bubblegum', accent: 'rose' },
  'پک-کریستال-رنگین‌کمان': { slug: 'rainbow-crystal-pack', accent: 'grape', rainbow: true },
  'کلاستر-کریستال-رنگین-کمانی': { slug: 'rainbow-crystal-cluster', accent: 'teal', rainbow: true },
  'جار-کریستال-ترش': { slug: 'sour-crystal-jar', accent: 'citrus' },
  'پودر-ترش': { slug: 'sour-powder', accent: 'leaf' },

  // شکلات ها
  'باکس-شکلات-مغزدار': { slug: 'filled-chocolate-box', accent: 'caramel' },
  'باکس-مینی-تبلتی': { slug: 'mini-tablet-box', accent: 'cocoa' },
  'قلب-شکلاتی': { slug: 'chocolate-heart', accent: 'ruby' },
  'خرس-شکلاتی': { slug: 'chocolate-bear', accent: 'caramel' },
  'دسته-PS-شکلاتی': { slug: 'chocolate-ps-controller', accent: 'indigo' },
  'تبلتی-های-فیلینگ-دار': { slug: 'filled-tablets', accent: 'cocoa' },
  'آجیل-شکلاتی-چهار-مغز': { slug: 'four-nut-chocolate', accent: 'caramel' },
  'باکس-بن-بن': { slug: 'bonbon-box', accent: 'berry' },
  'قلب-سورپرایز-همراه-چکش': { slug: 'surprise-heart-hammer', accent: 'rose' },
  'پاپسیکل-شکلاتی-بزرگ': { slug: 'chocolate-popsicle-large', accent: 'tangerine' },
  'پاپسیکل-شکلاتی-کوچک': { slug: 'chocolate-popsicle-small', accent: 'tangerine' },
  'پرتزل-کاراملی': { slug: 'caramel-pretzel', accent: 'amber' },

  // دوره های آنلاین
  'دوره-آنلاین-کریستال-خوراکی': { slug: 'edible-crystal-course', accent: 'grape' },
}

/** Product pages not linked from the home page and therefore not discoverable by crawling. */
export const EXTRA_SLUGS = ['دوره-آنلاین-کریستال-خوراکی']

export const CATEGORY_BY_FA: Record<string, 'crystals' | 'chocolates' | 'courses'> = {
  'کریستال ها': 'crystals',
  'شکلات ها': 'chocolates',
  'دوره های آنلاین': 'courses',
}
