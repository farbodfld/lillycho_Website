/**
 * Draws one film, frame by frame, wherever the reader has scrolled to.
 *
 * Downloading goes from coarse to fine (every 8th frame, then every 4th, every
 * 2nd, the rest), so that shortly after it starts the whole film can be
 * scrubbed, and it only gets smoother from there. Whatever is missing is stood
 * in for by the nearest frame there is.
 *
 * The compressed frames stay in memory, about 1 to 3 MB. Decoded they would take
 * 200 to 500 MB, so only those around the current one are kept open, and every
 * 8th for a quick flick. Decoding happens outside the main thread.
 */

export interface Film {
  width: number
  height: number
  frames: readonly string[]
}

const PASSES = [8, 4, 2, 1]
const KEY_STEP = PASSES[0]
/** Decoded frames kept on each side of the current one. */
const WINDOW = 6
const DOWNLOADS = 4
const DECODES = 2

/**
 * How much to download. A taste is a few frames to start with, small enough that
 * somebody who never scrolls has not paid for a film; a slow line gets every 4th.
 */
export type Extent = 'taste' | 'slow' | 'all'
const EXTENTS: Record<Extent, { passes: number; frames: number }> = {
  taste: { passes: 1, frames: 5 },
  slow: { passes: 2, frames: Infinity },
  all: { passes: PASSES.length, frames: Infinity },
}

export class FilmPlayer {
  private readonly blobs = new Map<number, Blob>()
  private readonly bitmaps = new Map<number, ImageBitmap>()
  private readonly asked = new Set<number>()
  private readonly decoding = new Set<number>()
  private readonly abort = new AbortController()
  private downloads = 0
  private passes = 0
  private limit = 0
  private paused = false
  private target = 0
  private drawn = -1

  constructor(
    private readonly film: Film,
    private readonly context: CanvasRenderingContext2D,
    private readonly onFirstDraw: () => void,
  ) {}

  /** Asks for more of the film; asking for less than before changes nothing. */
  load(extent: Extent) {
    const { passes, frames } = EXTENTS[extent]
    this.passes = Math.max(this.passes, passes)
    this.limit = Math.max(this.limit, frames)
    this.download()
  }

  /** Nothing new is fetched while the film is off screen. */
  pause(paused: boolean) {
    this.paused = paused
    if (!paused) this.download()
  }

  /** Shows the frame at `progress`, from 0 to 1. */
  seek(progress: number) {
    this.target = Math.round(progress * (this.film.frames.length - 1))
    this.draw()
    this.decode()
  }

  destroy() {
    this.abort.abort()
    for (const bitmap of this.bitmaps.values()) bitmap.close()
    this.bitmaps.clear()
  }

  private nearest(indexes: Iterable<number>) {
    let best = -1
    for (const index of indexes) {
      if (best < 0 || Math.abs(index - this.target) < Math.abs(best - this.target)) best = index
    }
    return best
  }

  /** The missing frame of the coarsest unfinished pass that is nearest to the reader. */
  private nextDownload() {
    const last = this.film.frames.length - 1
    for (const step of PASSES.slice(0, this.passes)) {
      const missing = []
      for (let i = 0; i <= last; i += step) if (!this.asked.has(i)) missing.push(i)
      if (!this.asked.has(last)) missing.push(last)
      if (missing.length) return this.nearest(missing)
    }
    return -1
  }

  private download() {
    while (!this.paused && !this.abort.signal.aborted && this.downloads < DOWNLOADS && this.asked.size < this.limit) {
      const index = this.nextDownload()
      if (index < 0) return
      this.asked.add(index)
      this.downloads += 1
      fetch(`/hero/${this.film.frames[index]}`, { signal: this.abort.signal, priority: 'low' })
        .then(async (response) => {
          if (response.ok) this.blobs.set(index, await response.blob())
        })
        // A frame that does not arrive is stood in for by its neighbour.
        .catch(() => {})
        .finally(() => {
          this.downloads -= 1
          this.decode()
          this.download()
        })
    }
  }

  private wanted(index: number) {
    return index % KEY_STEP === 0 || Math.abs(index - this.target) <= WINDOW
  }

  private decode() {
    if (this.abort.signal.aborted) return
    for (const [index, bitmap] of this.bitmaps) {
      if (this.wanted(index) || index === this.drawn) continue
      bitmap.close()
      this.bitmaps.delete(index)
    }
    while (this.decoding.size < DECODES) {
      const index = this.nearest(
        [...this.blobs.keys()].filter(
          (i) => this.wanted(i) && !this.bitmaps.has(i) && !this.decoding.has(i),
        ),
      )
      if (index < 0) return
      this.decoding.add(index)
      createImageBitmap(this.blobs.get(index) as Blob)
        .then((bitmap) => {
          if (this.abort.signal.aborted) return bitmap.close()
          this.bitmaps.set(index, bitmap)
          this.draw()
        })
        // A browser that cannot read the format keeps showing the poster.
        .catch(() => this.blobs.delete(index))
        .finally(() => {
          this.decoding.delete(index)
          this.decode()
        })
    }
  }

  private draw() {
    const index = this.nearest(this.bitmaps.keys())
    if (index < 0 || index === this.drawn) return
    // The poster is the first frame; it holds until something better is there.
    if (this.drawn < 0 && Math.abs(index - this.target) > this.target) return
    this.context.drawImage(this.bitmaps.get(index) as ImageBitmap, 0, 0)
    if (this.drawn < 0) this.onFirstDraw()
    this.drawn = index
  }
}
