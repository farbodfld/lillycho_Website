'use client'

import { useEffect, useRef, useState } from 'react'
import films from '@/public/hero/manifest.json'
import { useMediaQuery, useReducedMotion } from '@/lib/useMediaQuery'
import { FilmPlayer } from './FilmPlayer'

/**
 * The upright film fills anything narrower than this, tablets held upright
 * included; the wide one needs room beside the candy for the words. The same
 * condition decides the layout in globals.css.
 */
const WIDE = '(min-aspect-ratio: 4/3)'
const STILL = '(prefers-reduced-motion: reduce)'

const ALT = 'کریستال‌های خوراکی رنگی لی‌لی‌چو که توی هوا پخش می‌شن و روی هم می‌شینن'

/** Which part of the pin moves the picture and the words, for each film. */
const MOVES = {
  // The candies rise to a fifth of the height before they fall: the words are
  // gone and the buttons are up under the header by then. The picture moves up
  // as they land, so that the pile is whole on a short screen too.
  tall: { lift: [0, 0.24], pan: [0.56, 0.82] },
  wide: { lift: null, pan: [0.4, 0.8] },
} as const

const SIGNS = ['scroll', 'wheel', 'touchstart', 'pointerdown', 'keydown'] as const

const between = (value: number, [from, to]: readonly [number, number]) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

const first = (names: string[]) => `/hero/${names[0]}`
const last = (names: string[]) => `/hero/${names[names.length - 1]}`

function connection() {
  const { connection: line } = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  }
  return { slow: Boolean(line?.saveData) || /2g|3g/.test(line?.effectiveType ?? '') }
}

/**
 * The film behind the first screen: a normal image, which is the page's largest
 * paint, and over it a canvas of the same size and place once there is a frame
 * to draw. The frames wait for the first sign of scrolling; on a good line the
 * first few are fetched before that, when the browser has nothing else to do.
 */
export function HeroFilm() {
  const reduced = useReducedMotion()
  const wide = useMediaQuery(WIDE)
  const name = wide ? 'wide' : 'tall'
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [playing, setPlaying] = useState<string | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const section = canvas?.closest<HTMLElement>('.hero')
    const stage = section?.querySelector<HTMLElement>('.hero-stage')
    const context = canvas?.getContext('2d', { alpha: false })
    if (reduced || !canvas || !section || !stage || !context) return

    const film = films[name]
    const moves = MOVES[name]
    canvas.width = film.width
    canvas.height = film.height
    const player = new FilmPlayer(film, context, () => setPlaying(name))
    const listening = new AbortController()
    const { signal } = listening
    const { slow } = connection()

    let frame = 0
    const update = () => {
      frame = 0
      const range = section.offsetHeight - stage.offsetHeight
      // With reduced motion there is no pin, and the still has its own place.
      if (range <= 0) return
      const progress = Math.min(1, Math.max(0, -section.getBoundingClientRect().top / range))
      stage.style.setProperty('--hero-lift', moves.lift ? between(progress, moves.lift).toFixed(4) : '0')
      stage.style.setProperty('--hero-pan', between(progress, moves.pan).toFixed(4))
      player.seek(progress)
    }
    const queue = () => {
      frame ||= requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', queue, { passive: true, signal })
    window.addEventListener('resize', queue, { signal })

    const begin = () => player.load(slow ? 'slow' : 'all')
    // A page restored half way down has already been scrolled.
    if (window.scrollY > 0) begin()
    for (const sign of SIGNS) window.addEventListener(sign, begin, { passive: true, once: true, signal })

    let idle = 0
    const whenIdle = () => {
      if (slow) return
      const taste = () => player.load('taste')
      // Safari has no idle callback.
      if ('requestIdleCallback' in window) idle = requestIdleCallback(taste)
      else setTimeout(() => signal.aborted || taste(), 1500)
    }
    if (document.readyState === 'complete') whenIdle()
    else window.addEventListener('load', whenIdle, { once: true, signal })

    const visible = new IntersectionObserver(([entry]) => player.pause(!entry.isIntersecting))
    visible.observe(section)

    return () => {
      listening.abort()
      visible.disconnect()
      cancelAnimationFrame(frame)
      if (idle) cancelIdleCallback(idle)
      player.destroy()
      stage.style.removeProperty('--hero-lift')
      stage.style.removeProperty('--hero-pan')
      setPlaying(null)
    }
  }, [name, reduced])

  return (
    <div className="hero-film">
      <picture>
        <source type="image/avif" media={`${STILL} and ${WIDE}`} srcSet={last(films.wide.frames)} />
        <source type="image/avif" media={STILL} srcSet={last(films.tall.frames)} />
        <source type="image/avif" media={WIDE} srcSet={first(films.wide.frames)} />
        <source type="image/avif" srcSet={first(films.tall.frames)} />
        <source media={WIDE} srcSet={`/hero/${films.wide.fallback}`} />
        <img
          src={`/hero/${films.tall.fallback}`}
          alt={ALT}
          width={films.tall.width}
          height={films.tall.height}
          fetchPriority="high"
        />
      </picture>
      {!reduced && <canvas ref={canvasRef} aria-hidden style={{ opacity: playing === name ? 1 : 0 }} />}
    </div>
  )
}
