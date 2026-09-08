# Lillycho — لی‌لی‌چو

The storefront for a Tehran handmade chocolate and edible-crystal-candy brand.
Persian, RTL, mobile-first, built around a scroll-scrubbed film of the product.

Front-end only: there is no payment gateway and no commerce backend. An order
ends as a formatted Persian message the customer sends to WhatsApp or Telegram,
which is how the brand has always taken orders.

## Running it

```bash
npm install
npm run dev          # http://localhost:3000
```

```bash
npm run build        # production build
npm start            # serve the production build
```

Requires Node 20+. The frame and font scripts additionally need **ffmpeg** and
**ffprobe** on `PATH`.

## Where things come from

Almost nothing in this repo is invented. Two scripts pull the real material in,
and both are safe to re-run.

### Products — `npm run scrape`

Reads the live shop at `lillycho.ir` and rewrites `data/products.ts`.

Every product page there carries a JSON-LD `Product` block, so the scrape reads
structured data rather than guessing at HTML. Per product it captures the name,
the verbatim description (with its paragraph structure, lifted from the rendered
page and reduced to a safe tag subset), the images, the price and the stock.

Notes worth knowing:

- Prices in the source are **ریال**. They are divided by ten to get تومان.
- Products with size or type variants use `AggregateOffer`, which carries no
  availability — stock for those comes from Sazito's `stockNumber` meta tag.
- Variant selectors (`سایز`, `نوع شکلات`, …) are read from the rendered form.
- Pages are cached in `.scrape-cache/`. Delete it to force a fresh fetch.

### Hero frames — `npm run frames`

Extracts the source film into two WebP sequences plus
`public/hero/manifest.json`. The film is not in the repository; the finished
frames are. To run this, put it at `assets/final_here_section_video.mp4`:

```bash
ffmpeg -i assets/final_here_section_video.mp4 \
  -vf "scale=1600:-2" -fps_mode passthrough \
  -c:v libwebp -quality 82 -compression_level 6 \
  public/hero/desktop/frame_%04d.webp
```

Desktop gets all 121 frames at 1600px (7.1 MB). Mobile gets every second frame
at 900px (61 frames, 1.7 MB) — halving the count rather than the resolution
keeps the candy sharp on a high-DPR phone while cutting the payload almost in
half, and a scroll-scrubbed sequence follows the reader's finger, so it never
reads as stepped.

### Fonts — `npm run fonts`

Downloads Vazirmatn, Estedad and Cormorant Garamond into `public/fonts/`. All
three are OFL-1.1 and all three are self-hosted: the audience is inside Iran,
where external font CDNs are unreliable, so the site never reaches out to Google
Fonts at runtime.

## Adding or editing a product

The catalogue is generated, so the source of truth is the live shop:

1. Add the product on `lillycho.ir`.
2. Add an entry to `scripts/catalog-map.ts` giving it a Latin routing slug and a
   jewel accent. The scrape **fails loudly** on any product without one, rather
   than silently skipping it.
3. Delete `.scrape-cache/home.html` and run `npm run scrape`.

To change only an accent colour, edit `JEWELS` in `scripts/catalog-map.ts` and
re-run the scrape. Run `node scripts/contrast.mjs` afterwards: every jewel has
to clear 3:1 against both dark grounds, and that script is the gate.

Never edit `data/products.ts` by hand — the next scrape overwrites it.

## Checks

| Command | What it proves |
|---|---|
| `npm run typecheck` | No type errors, no `any`. |
| `npm run lint` | ESLint, including the React hooks rules. |
| `node scripts/contrast.mjs` | Every colour pair the site uses clears WCAG AA. |
| `node scripts/responsive.mjs` | Every route at 320–2560px: no horizontal overflow, no touch target under 44px, no console errors. |
| `node scripts/flows.mjs` | Cart, checkout hand-off, and the custom-order builder, end to end on a phone. |
| `node scripts/shots.mjs <route> [scroll…]` | Screenshots at real viewports. `REDUCED=1` forces reduced motion. |

The three Playwright scripts need the dev or production server running, and
`BASE_URL` if it is not on `http://localhost:3111`.

## Layout

```
app/                routes; everything is static except the order stub
components/         hero/ the canvas renderer, home/ the movements, ui/ primitives
data/               products.ts (generated) and site.ts (hand-written copy)
lib/                motion vocabulary, Persian formatting, order messages, Jalali dates
scripts/            scrape, frames, fonts, and the QA gates above
public/hero/        the two frame sequences and their manifest
public/products/    product photography, downloaded from the live shop
```
