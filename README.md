# Lillycho — لی‌لی‌چو

The storefront for a Tehran handmade chocolate and edible-crystal-candy brand.
Persian, RTL, mobile-first, built around a scroll-scrubbed film of the product.

A complete shop: Postgres catalogue with per-variant price and stock, Google
sign-in, a server-side cart, checkout with coupons and shipping methods,
card-to-card payment with receipt upload (ZarinPal behind the same interface),
order tracking for the customer and an admin panel for the brand. It replaces
the Sazito shop at lillycho.ir. Stack: Next.js 16, Prisma 7 on Supabase
Postgres, Supabase Storage, Better Auth, Resend.

## Running it

First time: copy `.env.example` to `.env` and fill it in. Each value is explained
there, with where to get it. Then:

```bash
npm install
npx prisma migrate deploy        # create the tables
npx prisma db seed               # load the 33 products, shipping methods, settings
npx tsx scripts/storage-setup.ts # create the public Storage bucket
npm run dev                      # http://localhost:3000
```

Customers sign in (and sign up) with Google. Staff never do: they sign in at
`/admin/login` with a username and password. On a fresh database that page
creates the owner account instead, guarded by `ADMIN_SETUP_CODE`; the owner
adds further admins under «مدیرها و رمز» in the panel.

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

The database is the source of truth. Names, descriptions, photos, per-variant
prices and stock, and visibility are edited in **/admin/products**; saving
revalidates the storefront pages that show the product. Raising a variant's
stock from zero emails everyone who pressed «خبرم کن».

`npm run scrape` and `data/products.ts` survive only as the one-time import from
the old Sazito shop: `prisma/seed.ts` reads that file and imports only slugs not
yet in the database, so re-running it never undoes edits made in the panel.

## Checks

| Command | What it proves |
|---|---|
| `npm run typecheck` | No type errors, no `any`. |
| `npm run lint` | ESLint, including the React hooks rules. |
| `node scripts/contrast.mjs` | Every colour pair the site uses clears WCAG AA. |
| `node scripts/responsive.mjs` | Every route at 320–2560px: no horizontal overflow, no touch target under 44px, no console errors. |
| `node scripts/flows.mjs` | Cart, checkout validation, and the custom-order builder, end to end on a phone. |
| `node scripts/flows-commerce.mjs` | The real thing against the database: cart → checkout with coupon and a tampered price → receipt upload → admin approval → PAID; cancel restores stock; two buyers racing for the last box get exactly one order. Cleans up after itself. |
| `node scripts/flows-staff.mjs` | Staff accounts: first-run owner setup (wrong code refused), owner creates an admin, username/password sign-in, a plain admin cannot manage staff, a reset ends sessions at once, removal locks out, a Google customer cannot enter `/admin`, sign-in is rate limited. Cleans up after itself. |
| `node scripts/responsive-auth.mjs` | The signed-in `/account` and `/admin` pages at four widths. |
| `node scripts/shots.mjs <route> [scroll…]` | Screenshots at real viewports. `REDUCED=1` forces reduced motion. |

The Playwright scripts need the dev or production server running, and
`BASE_URL` if it is not on `http://localhost:3000`. The two that sign in write a
throwaway session straight into the database (Google sign-in cannot be scripted)
and delete it afterwards.

## Layout

```
app/                routes; product and category pages are prerendered
app/actions/        Server Actions — every one authorizes itself first
app/admin/          the admin panel        app/account/  the customer's account
components/         hero/ the canvas renderer, home/ the movements, ui/ primitives,
                    admin/, account/, checkout/, order/
data/               products.ts (Sazito import fixture) and site.ts (copy)
lib/                catalog, cart, orders (the transaction), payment/ drivers,
                    storage, notify/, auth + auth/dal, formatting, Jalali dates
prisma/             schema, migrations, seed
scripts/            scrape, frames, fonts, storage setup, and the QA gates above
public/hero/        the two frame sequences and their manifest
public/products/    product photography, downloaded from the live shop
```
