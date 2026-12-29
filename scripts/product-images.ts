/**
 * Prepares the catalogue's photos for their coloured tiles.
 *
 *   npm run photos
 *
 * Reads every photo named in data/products.ts and writes the prepared copy
 * beside it as `<name>-tile.webp`. Originals are never changed. A photo that is
 * not a product on light paper gets no copy, and the shop shows it as it is.
 */
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { products } from '../data/products'
import { treatPhoto } from '../lib/product-photo'

/** A white box: evened out with the paper it stands on, it would disappear. */
const AS_SHOT = ['/products/rainbow-crystal-pack/01.webp']

async function main() {
  let bytes = 0
  const kept: string[] = []
  const images = products.flatMap((product) => product.images)
  for (const image of images) {
    const from = join('public', image)
    const to = from.replace(/\.\w+$/, '-tile.webp')
    const treated = AS_SHOT.includes(image) ? null : await treatPhoto(await readFile(from))
    if (treated) {
      await writeFile(to, treated)
      bytes += treated.length
    } else {
      await rm(to, { force: true })
      kept.push(image)
    }
  }
  console.log(`${images.length - kept.length} photos prepared, ${Math.round(bytes / 1024)} KB`)
  if (kept.length) console.log(`shown as they are: ${kept.join(', ')}`)
}

void main()
