'use client'

import { POSTER, heroManifest } from './useFrameSequence'

/**
 * The hero's first frame, held until the canvas can paint and used as the
 * still under reduced motion.
 *
 * It is a `<picture>` rather than an `<img src={...}>` chosen in JS: the source
 * has to be decided while the HTML is being parsed, or a phone downloads the
 * 1600px desktop frame first and the largest paint waits on it. The same media
 * queries are preloaded in app/layout.tsx.
 *
 * This image, not the canvas, carries the alt text. A canvas cannot be the
 * largest contentful paint and is awkward to describe; the poster is a real
 * image of the same thing, so it is the one the page describes and the canvas
 * is marked decorative.
 */
/** The clip described once, for anyone who cannot see it. */
export const HERO_ALT =
  'کریستال‌های خوراکی رنگی لی‌لی‌چو که از یک انفجار نور بیرون می‌پاشند و روی هم می‌نشینند'

export function HeroPoster() {
  return (
    <picture>
      <source media="(max-width: 767px)" srcSet={POSTER.mobile} />
      <source media="(min-width: 768px)" srcSet={POSTER.desktop} />
      <img
        src={POSTER.desktop}
        alt={HERO_ALT}
        /* Intrinsic size, so the image reserves its box before it loads.
           Without it the poster lays out at zero height and the whole page
           jumps when it arrives. */
        width={heroManifest.sets.desktop.width}
        height={heroManifest.sets.desktop.height}
        fetchPriority="high"
        decoding="async"
        className="h-full w-full object-cover"
      />
    </picture>
  )
}
