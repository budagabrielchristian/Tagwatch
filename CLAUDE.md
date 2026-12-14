# Tagwatch

Price tracker for Romanian online stores: people track products, get alerts, and see whether a "discount" is real
(lowest price of the 30 days before the discount, as the law requires) or a fake one. Impartial by design.

The plan lives in `PLAN.md`, the to-do list in `README.md` ("Ce a rămas de făcut"), and the per-store research in
`docs/surse-scraping.md`. All three are in Romanian; keep them current when something changes.

## Hard rules

- **No affiliates, ever.** No affiliate feeds, APIs, links or commissions (this also excludes Amazon, whose only route is
  its affiliate API). A store that blocks us is added only through a written no-commission agreement or allowlist.
- **Polite scraping only.** Respect robots.txt, keep ≥5 s between requests to the same store (`PoliteFetcher`), stop
  for 30 minutes on a block. Never bypass anti-bot pages, CAPTCHAs or blocks, and never pretend to be a browser:
  the user agent is `TagwatchBot`.
- **A store goes live only if** its robots.txt allows product pages, our bot receives the price in the page, and its
  terms don't forbid robots or data extraction. Terms are read by hand, not only by keyword search. Stores whose
  terms require consent (eMAG, Altex, Libris, iStyle and the rest of section 2 in `docs/surse-scraping.md`) stay out
  until they agree.
- **What we keep from a store:** price, crossed-out price, stock, title, link, and the *address* of the main photo.
  Photos are shown from the store's own server (`<img>`, `no-referrer`), never copied. No descriptions or reviews.
- **No mass price reading.** The sitemap catalog holds links, names and photo addresses only. A price is read when
  someone tracks or opens a product; untracked products are re-read at most daily, and only while people keep
  opening them.
- **Git:** commit messages and PR descriptions name only the people on the project. Never add `Co-Authored-By:
  Claude` or any "Generated with Claude" line. Commit or push only when asked. Never commit `apps/api/.env`
  (it holds `ADMIN_TOKEN`) or `apps/api/data/`.

## Layout (npm workspaces, TypeScript)

- `apps/web`: Vite, React 19, Tailwind v4, TanStack Query, MSW mocks (`npm run dev:mock` works without the API).
- `apps/api`: Fastify, Drizzle, PGlite locally (`apps/api/data/`) or Postgres via `DATABASE_URL`. The background
  worker and the catalog indexer run in the same process.
  - `src/worker.ts`: reads due products; `kick(id)` reads one now, ahead of everything else.
  - `src/catalog.ts`: weekly sitemap catalog, one store at a time, only new or changed rows written.
  - `src/store-check.ts`: daily check of 3 known products per store; emails `ALERT_EMAIL` when a store's state changes.
  - `src/alerts.ts`: after each reading the worker queues the user alerts that fire (`alert_events`, held during quiet
    hours); `AlertSender` sends them by email (Resend, else the console) or Telegram (`src/telegram.ts`, a
    `getUpdates` bot that links accounts with `/start <code>`). Each watch has its own channels (email, Telegram or both).
    Shown on the web page `/admin`: accounts whose email is in `ADMIN_EMAILS` open it directly ("Admin" in the
    account menu); anyone else is asked for `ADMIN_TOKEN`.
  - `src/routes/products.ts`: products, search (tracked first, then catalog), `POST /products/open`.
- `packages/scraper`: `PoliteFetcher` (lanes `page` and `bulk`; `priority: "high"` for a user waiting), one parser
  per store in `src/stores/`, plus the table-driven "simple" stores.
- `packages/shared`: Zod schemas, `StoreCode`, `STORE_DATA`, `parseProductUrl`, the verdict detector,
  `simple-stores.ts`, `sizedImage`.

## Conventions

- **Money** is an integer number of bani (1 leu = 100 bani). One price point per product per day.
- **User-facing text and code comments are in Romanian**, written plainly. Code identifiers are in English.
- **Adding a simple store** (price, title and stock in JSON-LD): one row in `packages/shared/src/simple-stores.ts` (`listPrice`:
  the platform from `packages/scraper/src/listprice.ts`, `own` for a rule in `simple-extras.ts`, or null),
  its code in `StoreCode`, a migration that adds it to users' store settings (see `0008_new_simple_stores.sql`), and
  a line in `docs/surse-scraping.md`. A store that needs more (sizes, another format) gets its own
  parser in `packages/scraper/src/stores/` with fixtures in `test/`.
- **Crossed-out price and per-store fixes** for simple stores live in `packages/scraper/src/stores/simple-extras.ts`.
  Tie every rule to the page's own product (pages also show other discounted products), and set `listPrice` in
  the table only when the page has a real crossed-out price (Tefal's "PRP" is not one).
- **Condition** (new, open box, refurbished, used) lives in `packages/shared/src/condition.ts`. Only new offers can be
  called "cel mai mic preț". On Flip people track one grade (`externalId` `<id>:<grade>`, `?shape=` in the link); the
  page without a grade can be opened but not tracked.
- **Sizes in names** (`packages/shared/src/sizes.ts`): Elefant, Forit and Ozone sell each size as its own product. `groupSizes`
  in `routes/products.ts` merges them into one search result with `variants`; `sizes` on a result is for filtering only.
  Never convert UK/US sizes to EU.
- **Ozone and Carrefour names** come from links that lost letters; `packages/shared/src/titles.ts` repairs them. After adding
  words there, refresh those two catalogs.
- **Migrations:** edit `apps/api/src/db/schema.ts`, then run `npx drizzle-kit generate --name <name>` in `apps/api`.
  For data or SQL-only changes, use `--custom`. Migrations run at API start.
- **The local database runs on the server's thread.** Long queries or CPU work block every request: batch, page,
  and yield (`setImmediate`) in background jobs.

## Commands

- `npm run dev`: API on 127.0.0.1:3000 (reloads on change) and web on 5173. The user usually runs it; don't stop it.
- `npm test`, `npm run typecheck`, `npm run build`: run all three before saying work is done.
- `npm run live -w @tagwatch/scraper -- <perStore> <out.txt> [store,store]`: reads real products from each store's
  sitemap, at the polite rate.
- Admin routes need the `x-admin-token` header (`ADMIN_TOKEN` from `apps/api/.env`):
  - `POST /api/admin/collect`: add links without a user.
  - `POST /api/admin/catalog/refresh {"stores": [...]}`: re-read the catalog now.
  - `GET /api/stores/health`: per-store state and catalog size (no token needed).
  - `GET /api/admin/stores`: the same, with the daily check's problems; `POST /api/admin/stores/check {"stores": [...]}` checks now.
