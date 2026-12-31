# Lillycho — لی‌لی‌چو

The storefront for a Tehran handmade chocolate and edible-crystal-candy brand.
Persian, RTL, mobile-first, built around a scroll-scrubbed film of the product.

A complete shop: Postgres catalogue with per-variant price and stock,
sign-in by SMS code or Google, a server-side cart, checkout with coupons and shipping methods,
card-to-card payment with receipt upload (ZarinPal behind the same interface),
order tracking for the customer and an admin panel for the brand. It replaces
the Sazito shop at lillycho.ir. Stack: Next.js 16, Prisma 7 on Supabase
Postgres, Supabase Storage, Better Auth, Resend.

## Running it

Requires Node 20+, a free Supabase project and, for Google sign-in, a
Google OAuth client.

1. **Install**, then copy `.env.example` to `.env`. The steps below fill it in.

   ```bash
   npm install
   ```

2. **Database.** Create a project at [supabase.com](https://supabase.com). Under
   *Connect → ORMs → Prisma* copy both connection strings and put the database
   password in them. They are not interchangeable: `DATABASE_URL` is the pooled
   one (port 6543), `DIRECT_URL` the direct one for migrations (port 5432).

3. **Storage.** From the project's API settings copy `SUPABASE_URL` and
   `SUPABASE_SERVICE_ROLE_KEY`. The second is an administrator key and must stay
   on the server. Leave both empty to keep uploads in local folders.

4. **Google sign-in.** In the [Google Cloud Console](https://console.cloud.google.com)
   set up the OAuth consent screen (External), then create an OAuth client of type
   *Web application* with origin `http://localhost:3000` and redirect URI
   `http://localhost:3000/api/auth/callback/google`. Copy `GOOGLE_CLIENT_ID` and
   `GOOGLE_CLIENT_SECRET`. Publish the consent screen, or only listed test users
   can sign in. Without the keys, or with `GOOGLE_SIGN_IN=off`, the button is not
   shown and nothing else changes.

5. **Secrets.** Generate `BETTER_AUTH_SECRET` with `openssl rand -base64 32` and
   `ADMIN_SETUP_CODE` with `openssl rand -hex 16`.

6. **Demo or real shop.** `APP_ENV=demo` shows «نسخه‌ی نمایشی», asks search engines
   to stay away and allows `PAYMENT_DRIVER=mock`, a pretend bank page. Any other
   value, or none, is the real shop, and the site refuses to start with the mock
   gateway there.

7. **Create the tables, load the catalogue and start.**

   ```bash
   npx prisma migrate deploy        # create the tables
   npx prisma db seed               # load the 33 products, shipping methods, settings
   npx tsx scripts/storage-setup.ts # create the Storage buckets (photos, private receipts)
   npm run dev                      # http://localhost:3000
   ```

8. **Create the owner account** at `/admin/login` with the setup code, then enter
   the bank card number under `/admin/settings`. Without it, buyers paying card to
   card see no card number.

Optional: `RESEND_API_KEY` sends the emails and `OWNER_EMAIL` receives the ones
about new orders and receipts (without them, messages only appear in the admin
panel), `ZARINPAL_MERCHANT_ID` is for the online gateway, and `CRON_SECRET`
protects the daily job, which `vercel.json` schedules. In production it stays
closed without it. `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL` connect a language
model; without them the AI is off and everything else works as usual.

Customers sign in, and sign up, with a code sent to their phone or with Google.
No SMS provider is connected yet: in the demo, the numbers in
`DEMO_PHONE_NUMBERS` get their code on the page, and no other number can use SMS.
Accounts are never merged by themselves; a signed-in customer adds the other way
in from `/account`. Staff use neither: they sign in at
`/admin/login` with a username and password. On a fresh database that page
creates the owner account instead, guarded by `ADMIN_SETUP_CODE`; the owner
adds further admins under «مدیرها و رمز» in the panel.

```bash
npm run build        # production build
npm start            # serve the production build
```

To deploy, give the host the same variables, with `BETTER_AUTH_URL` set to the
site's own address and `CRON_SECRET` filled in, and add that address and its
`/api/auth/callback/google` to the Google client. A build never changes the
database: run `npx prisma migrate deploy` yourself. `vercel.json` puts the
functions in Dublin, next to a Supabase project in `eu-west-1`; change `regions`
if yours is elsewhere.

```bash
npm run db:export            # save every table to ~/lillycho-backups first
npm run demo:reset           # demo only: what a reset would remove
npm run demo:reset -- --yes  # export, then empty orders, carts and messages
```

## Tests

```bash
npm test             # server logic only, about a minute
npm run test:all     # that, plus a build and every browser flow
```

Both use the database in `.env`, but only a Postgres schema called `test`, which
they drop and rebuild. They refuse to start on any other schema, keep uploads in
a local folder, and compare the content of every `public` table before and
after. Do not run two at once: they share the schema.

Neither talks to a real language model. `npm run ai:check` does, by hand: it asks
thirty sentences, scores the tools, numbers and honesty of the answers, and takes
about 70 of the free requests of the day.

## How the server is laid out

- `lib/admin/` is what staff can do to prices, stock, orders and requests. The
  panel uses it, and so does a proposal of the AI after a yes.
- `lib/ai/` is the connection to the language model, its limits (`limits.ts`) and
  its tools. `window/` serves customers and cannot import `owner/`, which serves
  staff. The model finds words; the code looks up, calculates and decides. A
  change it prepares is a proposal and waits for a person.
- `lib/shop/` is what the shop can do: search and read products, check stock,
  change a cart, place and read an order, ask for a custom one. Plain functions
  that take who is asking, validate their input, and check permission. Pages and
  Server Actions only translate to and from them.
- `lib/order-state.ts` is the only place an order changes status. It also puts
  back stock and coupon uses, exactly once.
- `lib/payment/` has one driver per gateway; `lib/payments.ts` opens, verifies and
  records payments the same way for all of them. "Could not reach it" is never
  treated as "not paid".
- `lib/expiry.ts` cancels unpaid orders whose time is up, but asks the gateway
  first: the buyer may have paid and closed the browser.
- `lib/notify/` writes every message to customers and to the owner.
- `lib/revalidate.ts` knows which prerendered pages show a product.
- `lib/seo.ts` has each page's title, description, canonical address and structured
  data. `lib/old-addresses.ts` leads the addresses of the previous site to the new
  ones. `/sitemap.xml`, `/robots.txt` and the product feed `/feed/google.xml` are
  made from the catalogue.
- `lib/log.ts` writes errors as one line of JSON and keeps them for the panel
  («خطاهای سایت»), without personal data. `/api/health` answers 200 while the
  database can be reached and 503 when it cannot.
- `lib/counts.ts` counts product views, additions to a cart and checkouts per day,
  and nothing about who. The panel shows them under «آمار».
- Actions a customer can call return `Result` from `lib/result.ts`, never throw.

Unpaid orders hold stock for 30 minutes (gateway) or 24 hours (card-to-card),
then cancel themselves. While a gateway does not answer, an order is kept for up
to 24 hours and asked about every half hour. This happens whenever anybody opens
a page, at checkout, when the admin opens the orders, and in the daily cron.

The frame and font scripts additionally need **ffmpeg** and **ffprobe** on
`PATH`.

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

### What changed on the live shop: `npm run catalog:sync`

Reads the shop's pages fresh and prints what differs from the database: prices,
stock, names, categories, models, and new or missing products. It writes nothing
unless it is given `-- --apply`; `-- --only=price,stock` limits it. When it writes,
new products are made hidden, missing ones are hidden instead of deleted, and
texts are left alone. Tested in `tests/catalog-sync.test.ts`.

### Hero film: `npm run frames`

Turns the two films into the frames the home page scrubs through, plus
`public/hero/manifest.json`. The films are not in the repository; the finished
frames are. To replace the film, put the new files at `assets/hero/hero-wide.mp4`
(16:9) and `assets/hero/hero-tall.mp4` (9:16) and run the command. It needs ffmpeg.

| Set | Frames | Size | Total |
| --- | --- | --- | --- |
| wide | 90, AVIF | 1600x900 | 2.79 MB |
| tall | 52, AVIF | 720x1280 | 1.11 MB |

Start, end, quality and limits of each film are at the top of `scripts/frames.mjs`.
A visitor who never scrolls gets the first frame and four or five more.

### Fonts — `npm run fonts`

Downloads Vazirmatn and Estedad and cuts them down to the characters and weights
the site shows, from 239 KB to 50 KB (`scripts/fonts.py`). It needs Python with
`fonttools` and `brotli`. Both are OFL-1.1 and both are self-hosted: the audience
is inside Iran, where external font CDNs are unreliable, so the site never reaches
out to Google Fonts at runtime.

### Product photos — `npm run photos`

Photos taken on light paper get a second copy, `*-tile.webp`: the paper made
even and white, and cut close to the product. The site multiplies it onto a
coloured tile. The originals are never changed, and a photo without light paper
around it is shown as it is. Uploads in the panel go through the same steps
(`lib/product-photo.ts`), with a preview and the choice to keep the original.

## Adding or editing a product

The database is the source of truth. Names, descriptions, photos, per-variant
prices and stock, and visibility are edited in **/admin/products**; saving
revalidates the storefront pages that show the product. Raising a variant's
stock from zero emails everyone who pressed «خبرم کن».

The best sellers and the gift for each occasion are chosen in **/admin/home**.
Sold-out products leave the home page by themselves and come back with stock.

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
| `node scripts/flows.mjs` | Cart, checkout validation, the custom-order builder, quick add, search and filters on a phone, and the lists without JavaScript. |
| `node scripts/flows-home.mjs` | Best sellers, occasions and photo uploads from the panel to the shop, and back. |
| `node scripts/flows-commerce.mjs` | The real thing against the database: cart → checkout with coupon and a tampered price → receipt upload → admin approval → PAID; cancel restores stock; two buyers racing for the last box get exactly one order. Cleans up after itself. |
| `node scripts/flows-staff.mjs` | Staff accounts: first-run owner setup (wrong code refused), owner creates an admin, username/password sign-in, a plain admin cannot manage staff, a reset ends sessions at once, removal locks out, a Google customer cannot enter `/admin`, sign-in is rate limited. Cleans up after itself. |
| `node scripts/flows-demo.mjs` | A purchase through the mock gateway, all five outcomes, and what the panel shows. |
| `node scripts/flows-seo.mjs` | A build of the real shop (`APP_ENV=production`): every page in the sitemap, structured data against the page and the database, every old address, the feed; and that the demo says noindex. |
| `node scripts/lighthouse.mjs <address>` | Lighthouse on a phone, median of three runs, for the home, a category and a product page. |
| `node scripts/flows-signin.mjs` | Sign-in by code, adding a number, a number that is taken, Google blocked, silent and switched off. |
| `node scripts/flows-hero.mjs` | The film at eight screen sizes, its weight for somebody who never scrolls, reduced motion, and scrubbing at 4x CPU slowdown. |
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
components/         hero/ the canvas renderer, home/ its sections, ui/ primitives,
                    admin/, account/, checkout/, order/
data/               products.ts (Sazito import fixture) and site.ts (copy)
lib/                catalog, cart, orders (the transaction), payment/ drivers,
                    storage, notify/, auth + auth/dal, formatting, Jalali dates
prisma/             schema, migrations, seed
scripts/            scrape, frames, photos, fonts, storage setup, and the QA gates above
public/hero/        the two frame sequences and their manifest
public/products/    product photography, downloaded from the live shop
```
