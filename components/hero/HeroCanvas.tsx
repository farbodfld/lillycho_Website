'use client'

/**
 * The hero: a pinned canvas whose frames are scrubbed by scroll position.
 *
 * Two problems the naive version gets wrong, both solved here:
 *
 * 1. **The seam.** The clip is 3:2 landscape and the viewport rarely is, so a
 *    padded-cover draw leaves bars at the edges. The renderer samples the
 *    frame's own left and right edges and paints a vertical gradient into the
 *    padding, then publishes that colour to `--lc-hero-edge` so the surrounding
 *    page tracks it. The frame's edge drifts from #421C59 to #704B85 across the
 *    sequence, so a single static background would visibly seam.
 *
 * 2. **The crop.** Pure cover clips the crystal mound out of frame on a phone.
 *    `IMAGE_SCALE` pulls the draw back so the composition always survives, and
 *    the mound is biased toward the lower half where it actually sits.
 */

import { useEffect, useRef } from 'react'
import { loadGsap } from '@/lib/motion'
import { useIsMounted, useReducedMotion } from '@/lib/useMediaQuery'
import { useFrameSequence } from './useFrameSequence'
import { HeroPoster } from './HeroPoster'

/** 0.82–0.90 is the sweet spot on a landscape viewport: closer to 1 and the mound clips. */
const IMAGE_SCALE = 0.88

/** The animation should have resolved by roughly 55% of the pinned scroll. */
const FRAME_SPEED = 1.95

/** The mound sits low in frame, so a landscape draw is nudged up rather than centred. */
const VERTICAL_BIAS = 0.44

/**
 * A portrait phone is roughly 0.46 wide-to-tall against a 1.5 source, so cover
 * mode would crop about two thirds of every frame — at the start of the clip
 * that slices the burst in half. Below this ratio the renderer switches to
 * fitting the width and anchoring the frame to the bottom of the viewport,
 * letting the sampled gradient carry the space above it. That space is not
 * wasted: it is where the headline sits.
 */
const PORTRAIT_BELOW = 0.78

/** Horizontal samples the top band is averaged down to before being stretched. */
const BLUR_SAMPLES = 8

/**
 * How far past the viewport width the frame is drawn on a portrait screen.
 * The crystal mound spans roughly half the source width, so 1.7 is the most
 * the frame can be pushed while still keeping the mound whole — and the bigger
 * the frame, the less of the viewport is left to fill.
 */
const PORTRAIT_BLEED = 1.7

interface Props {
  /**
   * Called on every scrub with two different clocks:
   * `frame` is the accelerated one the sequence runs on, so the copy can key
   * off the burst; `scroll` is the raw pin progress, so the copy can be timed
   * against the section rather than against an animation that finishes early.
   */
  onProgress?: (frame: number, scroll: number) => void
}

export function HeroCanvas({ onProgress }: Props) {
  const mounted = useIsMounted()
  const reduced = useReducedMotion()

  const { frames, set, ready, progress } = useFrameSequence(mounted && !reduced)

  const sectionRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawnRef = useRef(-1)
  const indexRef = useRef(0)
  const lastGoodRef = useRef<HTMLImageElement | null>(null)
  const edgeRef = useRef({
    top: '#421C59',
    bottom: '#6B3A74',
    corner: '#421C59',
    glow: '#A45D95',
    glowRgb: [164, 93, 149] as readonly [number, number, number],
  })

  useEffect(() => {
    if (reduced || !mounted) return

    const canvas = canvasRef.current
    const section = sectionRef.current
    if (!canvas || !section) return

    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return

    // Reused every frame to average the top band down; allocating one canvas
    // per draw would churn memory at scroll speed.
    const blurCanvas = document.createElement('canvas')
    blurCanvas.width = BLUR_SAMPLES
    blurCanvas.height = 1
    const blurCtx = blurCanvas.getContext('2d')
    if (!blurCtx) return

    /**
     * Reads four points out of the frame so the surrounding fill can be built
     * from the frame's own light rather than guessed at.
     *
     * `corner` and `glow` are what the portrait fill is made of: the clip's top
     * corners are always clean gradient, while its top centre carries the bloom
     * rising off the burst. `bottom` is published to the page so the section
     * below the hero continues the same colour.
     */
    const sampleEdges = (img: HTMLImageElement) => {
      const probe = document.createElement('canvas')
      probe.width = 1
      probe.height = 1
      const probeCtx = probe.getContext('2d', { willReadFrequently: true })
      if (!probeCtx) return

      const read = (x: number, y: number) => {
        probeCtx.drawImage(img, x, y, 1, 1, 0, 0, 1, 1)
        const [r, g, b] = probeCtx.getImageData(0, 0, 1, 1).data
        return { css: `rgb(${r} ${g} ${b})`, rgb: [r, g, b] as const }
      }

      const w = img.naturalWidth
      const h = img.naturalHeight
      const corner = read(Math.round(w * 0.02), Math.round(h * 0.02))
      const glow = read(Math.round(w * 0.5), Math.round(h * 0.02))

      edgeRef.current = {
        top: read(Math.round(w * 0.02), Math.round(h * 0.06)).css,
        bottom: read(Math.round(w * 0.02), Math.round(h * 0.94)).css,
        corner: corner.css,
        glow: glow.css,
        glowRgb: glow.rgb,
      }
      document.documentElement.style.setProperty('--lc-hero-edge', edgeRef.current.bottom)
    }

    const draw = (index: number) => {
      const img = frames.current[index] ?? lastGoodRef.current
      if (!img) return
      lastGoodRef.current = img

      // Sampling is cheap but not free; every twentieth frame is plenty to
      // track a gradient that drifts slowly.
      if (index % 20 === 0) sampleEdges(img)

      const { width: cw, height: ch } = canvas
      const portrait = cw / ch < PORTRAIT_BELOW

      let dw: number
      let dh: number
      let dy: number

      if (portrait) {
        // Crop only lightly sideways, then sit the frame on the bottom edge —
        // which is where the mound is anyway.
        dw = cw * PORTRAIT_BLEED
        dh = (dw * img.naturalHeight) / img.naturalWidth
        dy = ch - dh
      } else {
        const scale = Math.max(cw / img.naturalWidth, ch / img.naturalHeight) * IMAGE_SCALE
        dw = img.naturalWidth * scale
        dh = img.naturalHeight * scale
        dy = (ch - dh) * VERTICAL_BIAS
      }

      const dx = (cw - dw) / 2
      const iw = img.naturalWidth
      const ih = img.naturalHeight

      const band = Math.max(2, Math.round(ih * 0.03))
      const column = Math.max(2, Math.round(iw * 0.03))
      const bottom = dy + dh
      const end = dx + dw
      const edge = edgeRef.current

      if (dy > 0) {
        // Filling the space above the frame is the whole trick on a phone.
        //
        // Stretching the frame's top row straight up smears any candy touching
        // that row into a vertical streak. A flat colour cannot work either:
        // the row runs violet at the corners and pink in the middle, so it
        // bands at the join. So the band is first averaged down to eight
        // horizontal samples — which dissolves the candy while keeping the
        // violet-pink-violet sweep — then stretched. It meets the frame exactly
        // and has nothing left in it to streak.
        // Only the span of the source row that is actually on screen may be
        // averaged. The frame is cropped horizontally here, and its off-screen
        // corners are much darker than its middle — including them is what
        // makes the fill read a shade too violet and puts a line at the join.
        const perPixel = dw / iw
        const sx0 = Math.max(0, -dx / perPixel)
        const sx1 = Math.min(iw, (cw - dx) / perPixel)

        blurCtx.clearRect(0, 0, BLUR_SAMPLES, 1)
        blurCtx.drawImage(img, sx0, 0, sx1 - sx0, band, 0, 0, BLUR_SAMPLES, 1)
        ctx.drawImage(blurCanvas, 0, 0, BLUR_SAMPLES, 1, 0, 0, cw, dy + 1)

        // A whisper of the clip's own corner tone at the very top so the field
        // gains depth, kept light enough that the join stays invisible.
        const depth = ctx.createLinearGradient(0, 0, 0, dy)
        depth.addColorStop(0, edge.corner)
        depth.addColorStop(1, 'rgb(0 0 0 / 0)')
        ctx.globalAlpha = 0.22
        ctx.fillStyle = depth
        ctx.fillRect(0, 0, cw, dy)
        ctx.globalAlpha = 1
      }

      // Landscape margins are thin, so the frame's own edge strips fill them
      // without any visible distortion.
      if (bottom < ch) ctx.drawImage(img, 0, ih - band, iw, band, 0, bottom, cw, ch - bottom)
      if (dx > 0) {
        ctx.drawImage(img, 0, 0, column, ih, 0, dy, dx, dh)
        ctx.drawImage(img, iw - column, 0, column, ih, end, dy, cw - end, dh)
      }

      ctx.drawImage(img, dx, dy, dw, dh)
    }

    // Assigning width or height wipes the canvas, and nothing else repaints it
    // until the next scroll — which on a phone means a blank hero after the
    // address bar collapses. Every resize therefore redraws the current frame.
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const width = Math.round(canvas.clientWidth * dpr)
      const height = Math.round(canvas.clientHeight * dpr)
      if (width === canvas.width && height === canvas.height) return
      canvas.width = width
      canvas.height = height
      drawnRef.current = -1
      draw(indexRef.current)
    }

    resize()
    window.addEventListener('resize', resize)
    if (ready) draw(0)

    // ScrollTrigger arrives in its own chunk after paint. Until it does the
    // canvas simply shows frame zero, which is what the poster showed anyway.
    let trigger: { kill: () => void } | null = null
    let cancelled = false

    void loadGsap().then(({ ScrollTrigger }) => {
      if (cancelled) return
      trigger = ScrollTrigger.create({
        trigger: section,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => {
          // Accelerating the frame index means the candy has settled well
          // before the pin releases, so the section does not end on a static
          // image.
          const accelerated = Math.min(self.progress * FRAME_SPEED, 1)
          const index = Math.min(Math.floor(accelerated * set.frameCount), set.frameCount - 1)
          onProgress?.(accelerated, self.progress)

          indexRef.current = index
          if (index === drawnRef.current) return
          drawnRef.current = index
          requestAnimationFrame(() => draw(index))
        },
      })
    })

    return () => {
      cancelled = true
      window.removeEventListener('resize', resize)
      trigger?.kill()
    }
  }, [frames, set, ready, reduced, mounted, onProgress])

  // Reduced motion: one still, no pin, no scrub, no sequence downloaded.
  if (reduced) {
    return (
      <div className="relative h-svh w-full overflow-hidden bg-orchid">
        <HeroPoster />
      </div>
    )
  }

  return (
    <div ref={sectionRef} className="relative h-full w-full">
      <div className="sticky top-0 h-svh w-full overflow-hidden bg-orchid">
        {/*
          The poster sits underneath permanently rather than being swapped out
          once the canvas is ready.

          A <canvas> is not eligible to be the largest contentful paint, and
          frame zero decodes almost instantly from cache — so a poster that
          unmounts the moment the canvas draws is never painted at all, and the
          largest paint falls through to whatever text happens to be on screen.
          Leaving a real image behind the canvas gives the page an honest, early
          LCP for a few kilobytes that were downloaded anyway.
        */}
        <div className="absolute inset-0">
          <HeroPoster />
        </div>

        <canvas
          ref={canvasRef}
          className={`relative block h-full w-full transition-opacity duration-500 ${
            ready ? 'opacity-100' : 'opacity-0'
          }`}
          /* The poster underneath carries the description; this is the same
             image, moving. */
          aria-hidden
        />

        {/* How much of the sequence is available to scrub, while it streams in. */}
        {progress < 1 && (
          <div
            className="absolute inset-x-0 bottom-0 h-px bg-gold/70 transition-[width] duration-300"
            style={{ width: `${Math.round(progress * 100)}%` }}
            aria-hidden
          />
        )}
      </div>
    </div>
  )
}
