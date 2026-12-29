import sharp from 'sharp'

/**
 * Prepares a studio photo for a coloured tile.
 *
 * The photos stand on white or grey paper. On a flat light tile, with
 * `mix-blend-mode: multiply`, pure white takes the colour of the tile, so the
 * paper is evened out to white, the picture is cropped to a square the product
 * fills, and the edges fade to white so that no rectangle shows.
 *
 * Returns null when the photo is not a product on light paper, such as a poster
 * or a photo of a table. That one is shown as it is.
 */

const SIZE = 900
/** The square is this much larger than the product: it fills about 88% of it. */
const ROOM = 1.13
const GRID = 80

/** Solves a small symmetric system by elimination. */
function solve(matrix: number[][], right: number[]): number[] {
  const n = right.length
  const rows = matrix.map((row, i) => [...row, right[i]])
  for (let i = 0; i < n; i++) {
    let pivot = i
    for (let r = i + 1; r < n; r++) if (Math.abs(rows[r][i]) > Math.abs(rows[pivot][i])) pivot = r
    ;[rows[i], rows[pivot]] = [rows[pivot], rows[i]]
    for (let r = 0; r < n; r++) {
      if (r === i) continue
      const factor = rows[r][i] / rows[i][i]
      for (let c = i; c <= n; c++) rows[r][c] -= factor * rows[i][c]
    }
  }
  return rows.map((row, i) => row[n] / row[i])
}

const terms = (x: number, y: number) => [1, x, y, x * x, y * y, x * y]
const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))

export async function treatPhoto(input: Buffer): Promise<Buffer | null> {
  const upright = await sharp(input)
    .rotate()
    .flatten({ background: '#ffffff' })
    .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = upright.info
  const raw = { width: w, height: h, channels: 3 as const }
  const source = upright.data

  // The paper, measured along the border and continued under the product.
  const small = await sharp(source, { raw }).resize(GRID, GRID, { fit: 'fill' }).raw().toBuffer()
  const paper: { at: number[]; rgb: number[] }[] = []
  let border = 0
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (y >= 7 && y < GRID - 4 && x >= 6 && x < GRID - 6) continue
      border += 1
      const i = (y * GRID + x) * 3
      const rgb = [small[i], small[i + 1], small[i + 2]]
      const high = Math.max(...rgb)
      if (high > 185 && (high - Math.min(...rgb)) / high < 0.12) {
        paper.push({ at: terms(x / (GRID - 1), y / (GRID - 1)), rgb })
      }
    }
  }
  if (paper.length < border * 0.9) return null
  const fit = [0, 1, 2].map((channel) => {
    const matrix = Array.from({ length: 6 }, (_, r) =>
      Array.from({ length: 6 }, (_, c) => paper.reduce((sum, { at }) => sum + at[r] * at[c], 0)),
    )
    return solve(matrix, terms(0, 0).map((_, r) => paper.reduce((sum, { at, rgb }) => sum + at[r] * rgb[channel], 0)))
  })
  const grey = paper.reduce((sum, { rgb }) => sum + Math.min(...rgb), 0) / paper.length < 243

  const even = Buffer.alloc(w * h * 3)
  const away = Buffer.alloc(w * h)
  const colour = Buffer.alloc(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1)
      const v = y / (h - 1)
      const i = y * w + x
      for (let c = 0; c < 3; c++) {
        const f = fit[c]
        const white = f[0] + f[1] * u + f[2] * v + f[3] * u * u + f[4] * v * v + f[5] * u * v
        even[i * 3 + c] = Math.round(clamp((source[i * 3 + c] / Math.max(white, 120)) * 258, 0, 255))
      }
      const low = Math.min(even[i * 3], even[i * 3 + 1], even[i * 3 + 2])
      const high = Math.max(even[i * 3], even[i * 3 + 1], even[i * 3 + 2])
      away[i] = 255 - low
      colour[i] = high ? ((high - low) / high) * 255 : 0
    }
  }

  const flat = { width: w, height: h, channels: 1 as const }
  const soft = (plane: Buffer, sigma: number) =>
    sharp(plane, { raw: flat }).blur(sigma).toColourspace('b-w').raw().toBuffer()

  // Where the product is. A row or column counts once a few pixels of it do, so
  // dust is ignored and a printed measure beside the product is not.
  const mask = await soft(away, 3)
  const rows = new Uint32Array(h)
  const columns = new Uint32Array(w)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x] > 26) {
        rows[y] += 1
        columns[x] += 1
      }
    }
  }
  const top = rows.findIndex((count) => count > 3)
  const left = columns.findIndex((count) => count > 3)
  if (top < 0 || left < 0) return null
  const bottom = h - 1 - rows.slice().reverse().findIndex((count) => count > 3)
  const right = w - 1 - columns.slice().reverse().findIndex((count) => count > 3)

  // Grey paper keeps shadows and stains after it is evened out. Bright pixels
  // with next to no colour are paper; the product keeps its own.
  if (grey) {
    const calm = await soft(colour, 4)
    const lift = Buffer.alloc(w * h)
    for (let i = 0; i < w * h; i++) {
      lift[i] = 255 * clamp((45 - calm[i]) / 25) * clamp((255 - away[i] - 165) / 45)
    }
    const gentle = await soft(lift, 2)
    for (let i = 0; i < w * h * 3; i++) {
      even[i] += (255 - even[i]) * (gentle[Math.floor(i / 3)] / 255)
    }
  }

  const side = Math.round(Math.max(bottom - top, right - left) * ROOM)
  const y0 = Math.round((top + bottom - side) / 2)
  const x0 = Math.round((left + right - side) / 2)
  const square = Buffer.alloc(side * side * 3, 255)
  const fade = side * 0.05
  const [yFrom, yTo] = [Math.max(y0, 0), Math.min(y0 + side, h)]
  const [xFrom, xTo] = [Math.max(x0, 0), Math.min(x0 + side, w)]
  for (let y = yFrom; y < yTo; y++) {
    for (let x = xFrom; x < xTo; x++) {
      const keep = clamp(Math.min(x - xFrom, xTo - 1 - x, y - yFrom, yTo - 1 - y) / fade)
      for (let c = 0; c < 3; c++) {
        square[((y - y0) * side + x - x0) * 3 + c] = 255 - (255 - even[(y * w + x) * 3 + c]) * keep
      }
    }
  }

  return sharp(square, { raw: { width: side, height: side, channels: 3 } })
    .resize(Math.min(SIZE, Math.max(side, 720)))
    .webp({ quality: 84, smartSubsample: true })
    .toBuffer()
}
