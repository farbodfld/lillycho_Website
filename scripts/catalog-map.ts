/**
 * Hand-authored mappings that the scraper cannot derive from lillycho.ir.
 *
 * Persian product slugs make ugly percent-encoded URLs, so every product gets a
 * stable Latin routing slug here. The accent names the colour of the product's
 * tile, which is a design decision, not scraped data.
 */

import type { JewelName } from '../lib/catalog-types'

/** Persian source slug -> Latin routing slug + tile colour. */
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
  'کریستال-کوکاکولا': { slug: 'crystal-cola', accent: 'indigo' },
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
  'باکس-مینی-تبلتی': { slug: 'mini-tablet-box', accent: 'teal' },
  'قلب-شکلاتی': { slug: 'chocolate-heart', accent: 'rose' },
  'خرس-شکلاتی': { slug: 'chocolate-bear', accent: 'grape' },
  'دسته-PS-شکلاتی': { slug: 'chocolate-ps-controller', accent: 'indigo' },
  'تبلتی-های-فیلینگ-دار': { slug: 'filled-tablets', accent: 'cocoa' },
  'آجیل-شکلاتی-چهار-مغز': { slug: 'four-nut-chocolate', accent: 'caramel' },
  'باکس-بن-بن': { slug: 'bonbon-box', accent: 'grape' },
  'قلب-سورپرایز-همراه-چکش': { slug: 'surprise-heart-hammer', accent: 'rose' },
  'پاپسیکل-شکلاتی-بزرگ': { slug: 'chocolate-popsicle-large', accent: 'tangerine' },
  'پاپسیکل-شکلاتی-کوچک': { slug: 'chocolate-popsicle-small', accent: 'tangerine' },
  'پرتزل-کاراملی': { slug: 'caramel-pretzel', accent: 'caramel' },

  // انرژی بار
  'بار-جو-و-خرما-لی‌لی‌چو': { slug: 'oat-date-bar', accent: 'caramel' },
  'بار-شکلات-فندق-لی‌لی‌چو': { slug: 'hazelnut-chocolate-bar', accent: 'cocoa' },
  'گرانول-آجیلی-لی‌لی‌چو': { slug: 'nut-granola', accent: 'amber' },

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
