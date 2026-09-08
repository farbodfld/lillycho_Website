'use client'

/**
 * Loads a hero frame sequence.
 *
 * Two phases, because the first paint matters more than the scrub: a small
 * eager batch decodes immediately so the canvas can draw something real, then
 * the rest arrive on a low-priority queue that never competes with the LCP.
 *
 * The mobile set is chosen from the viewport, so a phone never downloads the
 * 7 MB desktop sequence.
 */

import { useEffect, useRef, useState } from 'react'
import manifest from '@/public/hero/manifest.json'
import { useIsMobileViewport } from '@/lib/useMediaQuery'

/** Frames decoded before the canvas is considered drawable. */
const EAGER_COUNT = 12

/** Parallel requests for the remaining frames. More than this starves other work. */
const QUEUE_WIDTH = 4

export interface FrameSet {
  path: string
  width: number
  height: number
  frameCount: number
}

export interface FrameSequence {
  /**
   * The decoded frames, exposed as a ref rather than an array: entries are
   * filled in as they load, and the renderer reads them inside an effect. A
   * plain array would have to be read during render, which React forbids for
   * mutable values.
   */
  frames: React.RefObject<(HTMLImageElement | undefined)[]>
  set: FrameSet
  /** True once the eager batch has decoded and the canvas can paint. */
  ready: boolean
  /** 0–1 across the whole sequence, for the loading indicator. */
  progress: number
}

const frameUrl = (set: FrameSet, index: number) =>
  `${set.path}/frame_${String(index + 1).padStart(4, '0')}.webp`

function load(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`frame failed: ${url}`))
    img.src = url
  })
}

export function useFrameSequence(enabled = true): FrameSequence {
  // Chosen during render, so a phone never even starts the desktop sequence.
  const isMobile = useIsMobileViewport()
  const set = (isMobile ? manifest.sets.mobile : manifest.sets.desktop) as FrameSet

  const [ready, setReady] = useState(false)
  const [progress, setProgress] = useState(0)
  const framesRef = useRef<(HTMLImageElement | undefined)[]>([])

  useEffect(() => {
    if (!enabled) return

    const chosen = set
    const frames: (HTMLImageElement | undefined)[] = new Array(chosen.frameCount)
    framesRef.current = frames

    let cancelled = false
    let loaded = 0

    const record = () => {
      loaded += 1
      if (!cancelled) setProgress(loaded / chosen.frameCount)
    }

    /**
     * The rest of the sequence — 60 more files on a phone — is held back until
     * the page has finished loading. Fetched at mount it competes with the
     * fonts and the product images for bandwidth and pushes the largest paint
     * out by seconds, for frames nobody can see until they scroll.
     */
    const loadRemaining = async () => {
      let next = 1
      const worker = async () => {
        while (!cancelled && next < chosen.frameCount) {
          const index = next++
          try {
            frames[index] = await load(frameUrl(chosen, index))
          } catch {
            // A missing frame is survivable: the renderer holds the last good one.
          }
          record()
        }
      }
      // The opening frames matter most, so they go first and in order.
      await Promise.all(Array.from({ length: Math.min(QUEUE_WIDTH, EAGER_COUNT) }, worker))
      await Promise.all(Array.from({ length: QUEUE_WIDTH }, worker))
    }

    const run = async () => {
      // Frame zero is already in the browser cache: it is the poster, preloaded
      // from the document head. Decoding it here lets the canvas paint at the
      // same moment the poster would have, so the largest paint lands early
      // rather than whenever the sequence happens to finish.
      try {
        frames[0] = await load(frameUrl(chosen, 0))
      } catch {
        // Without it the canvas simply waits for the next frame to arrive.
      }
      record()
      if (cancelled) return
      setReady(true)

      if (document.readyState === 'complete') {
        void loadRemaining()
      } else {
        window.addEventListener('load', () => void loadRemaining(), { once: true })
      }
    }

    void run()

    return () => {
      cancelled = true
    }
  }, [enabled, set])

  return { frames: framesRef, set, ready, progress }
}

/** The first frame of each sequence — the poster, and the reduced-motion still. */
export const POSTER = {
  mobile: frameUrl(manifest.sets.mobile as FrameSet, 0),
  desktop: frameUrl(manifest.sets.desktop as FrameSet, 0),
} as const

export const heroManifest = manifest
