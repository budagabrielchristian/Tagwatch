import { adapterFor, BlockedError, scrapeProduct } from "@tagwatch/scraper";
import {
  AddProductInput,
  OpenProductInput,
  addDays,
  brandOf,
  conditionOf,
  hasGrades,
  kindOf,
  isProfane,
  LIVE_STORES,
  PROFANITY_WARNING,
  needsGrade,
  parseQuery,
  scoreTitle,
  sizeInTitle,
  parseProductUrl,
  SIMPLE_STORES,
  type SimpleStoreCode,
  STORE_DATA,
  compareSizes,
  titleFromUrl,
  words,
  UpsertWatchInput,
  UserSettings,
  type Condition,
  type ProductDetail,
  type ProductSummary,
  type TrendingProduct,
  type SearchResult,
  type StoreOffer,
  type StoreCode,
  type TitleSize,
  type UserStats,
  type Watch,
} from "@tagwatch/shared";
import { and, desc, eq, inArray, ne, or, sql, type SQL } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireUser, type AppDeps } from "../app.ts";
import { catalogItems, products, userProducts, watches } from "../db/schema.ts";
import { asSearchResult, conditionFor, detail, formatVariant, historyFor, ownOffer, summaries, type ProductRow } from "../products.ts";
import { findSameModel } from "../matches.ts";
import { newId } from "../security.ts";
import { MINUTE, todayRo } from "../time.ts";

/** Litere mici, fără diacritice (inclusiv ş/ţ cu sedilă). Aceeași transformare ca `translate` din căutare. */
/** Tipul produsului pentru filtre; Okian vinde doar cărți („Nike Football Boots” e o carte). */
const kindFor = (store: StoreCode, title: string) => (store === "okian" ? "Cărți" : kindOf(title));
/** Un rezultat Flip cu o stare aleasă devine pagina dispozitivului, cu toate stările și prețul celei mai ieftine. */
function asPage(r: SearchResult): SearchResult {
  if (!hasGrades(r.store) || needsGrade(r)) return r;
  const priced = (r.variants ?? []).filter((v) => v.priceBani != null);
  const inStock = priced.filter((v) => v.inStock).map((v) => v.priceBani!);
  return {
    ...r,
    externalId: r.externalId.split(":")[0]!,
    url: r.url.split("?")[0]!,
    priceBani: inStock.length ? Math.min(...inStock) : r.variants ? null : r.priceBani,
    lastPriceBani: inStock.length ? null : priced.length ? Math.min(...priced.map((v) => v.priceBani!)) : r.lastPriceBani,
  };
}
/** Un rezultat cu potrivirea lui; `size` e mărimea din nume, când numele o spune. */
export interface Scored {
  r: SearchResult;
  score: number;
  size: TitleSize | null;
}

/**
 * Același produs vândut câte o mărime pe pagină (Elefant, Forit, Ozone) devine un singur rezultat, cu mărimile lui:
 * „Saucony … 42” și „Saucony … 43” → „Saucony …”, mărimile 42 și 43. Linkul rămâne al mărimii care se potrivește cel
 * mai bine (cea cerută în căutare), iar fiecare mărime își păstrează linkul, ca să poată fi urmărită.
 */
export function groupSizes(found: Scored[]): Scored[] {
  const groups = new Map<string, Scored[]>();
  const out: Scored[][] = [];
  for (const x of found) {
    // Un interval („36 41”) sau un produs cu mărimile pe aceeași pagină e deja un singur rezultat.
    if (!x.size || x.size.range || x.r.variants?.length) {
      out.push([x]);
      continue;
    }
    const key = `${x.r.store}|${x.r.condition ?? "new"}|${words(x.size.base).join(" ")}`;
    const group = groups.get(key);
    if (group) group.push(x);
    else {
      const fresh = [x];
      groups.set(key, fresh);
      out.push(fresh);
    }
  }
  return out.map((group) => {
    const best = group.reduce((a, b) => (b.score > a.score ? b : a));
    // Aceeași mărime de două ori: o păstrăm pe cea cu preț.
    const bySize = new Map<string, SearchResult>();
    for (const { r, size } of group) {
      const label = size?.sizes[0];
      if (!label) continue;
      const prev = bySize.get(label);
      if (!prev || (prev.priceBani == null && r.priceBani != null)) bySize.set(label, r);
    }
    if (bySize.size < 2) return best.size && !best.r.variants?.length ? { ...best, r: { ...best.r, sizes: best.size.sizes } } : best;
    const variants = [...bySize]
      .sort((a, b) => compareSizes(a[0], b[0]))
      .map(([label, r]) => ({
        label,
        url: r.url,
        priceBani: r.priceBani,
        // Preț fără stoc = epuizată; necitită = nu știm.
        inStock: r.priceBani != null ? true : r.lastPriceBani != null ? false : null,
      }));
    const prices = variants.flatMap((v) => (v.priceBani == null ? [] : [v.priceBani]));
    return {
      ...best,
      r: {
        ...best.r,
        title: best.size!.base,
        imageUrl: best.r.imageUrl ?? group.find((x) => x.r.imageUrl)?.r.imageUrl ?? null,
        priceBani: prices.length ? Math.min(...prices) : null,
        lastPriceBani: prices.length ? null : best.r.lastPriceBani,
        source: group.some((x) => x.r.source === "tracked") ? "tracked" : "catalog",
        variants,
      },
    };
  });
}

/** Câți candidați din catalog cântărim la o căutare (apoi îi ordonăm după potrivire). */
const CANDIDATES = 2_000;
/** Un text pus într-un `like`, cu `%`, `_` și `\\` luate ca litere. */
const likeSafe = (s: string) => s.replace(/[%_\\]/g, "\\$&");

const STORE_NAME: Record<StoreCode, string> = {
  altex: "Altex",
  amazon: "Amazon",
  forit: "Forit",
  carrefour: "Carrefour",
  elefant: "Elefant",
  notino: "Notino",
  aboutyou: "About You",
  epantofi: "epantofi",
  jysk: "JYSK",
  ozone: "Ozone",
  f64: "f64",
  mobexpert: "Mobexpert",
  ...(Object.fromEntries(SIMPLE_STORES.map((s) => [s.code, s.name])) as Record<SimpleStoreCode, string>),
};

/** O verificare cerută de utilizator nu pleacă mai des de atât: magazinul nu trebuie încărcat degeaba. */
const MANUAL_REFRESH_GAP = 5 * MINUTE;

async function trackedRows(deps: AppDeps, userId: string, productId?: string) {
  return deps.db
    .select({ product: products, addedAt: userProducts.addedAt })
    .from(userProducts)
    .innerJoin(products, eq(products.id, userProducts.productId))
    .where(productId ? and(eq(userProducts.userId, userId), eq(products.id, productId)) : eq(userProducts.userId, userId))
    .orderBy(desc(userProducts.addedAt));
}

/**
 * Notează deschiderea unui produs neurmărit; dacă n-are o citire din ultimele ~20 de ore, îl pune primul la citit.
 * Worker-ul citește produsele deschise în ultima zi, deci prețul vine în câteva secunde.
 */
async function markViewed(deps: AppDeps, p: ProductRow): Promise<ProductRow> {
  const now = new Date();
  const stale = !p.lastCheckedAt || now.getTime() - p.lastCheckedAt.getTime() > 20 * 60 * MINUTE;
  const readNow = stale && (p.state === "queued" || p.state === "done" || p.state === "failed") && p.nextCheckAt > now;
  const [row] = await deps.db
    .update(products)
    .set(readNow ? { viewedAt: now, nextCheckAt: now } : { viewedAt: now })
    .where(eq(products.id, p.id))
    .returning();
  deps.worker.kick(p.id);
  return row ?? p;
}

/** Când am cerut ultima oară prețul unei oferte găsite după nume (pagina se reîncarcă des cât se citește). */
const offerKicks = new Map<string, number>();

/**
 * Adaugă la pagina produsului același model din alte magazine, găsit după nume (`findSameModel`). Ofertele fără
 * preț recent se citesc acum, o dată: cineva s-a uitat la produs, deci e o citire la cerere, nu în masă.
 */
async function withOffers(deps: AppDeps, d: ProductDetail, p: ProductRow, userId: string): Promise<ProductDetail> {
  // Mărimile (încălțăminte, haine) nu se potrivesc după nume.
  if (p.variant && !hasGrades(p.store)) return d;
  const { db } = deps;
  const matches = await findSameModel(db, p);
  if (!matches.length) return d;
  const rows: ProductRow[] = [];
  for (const m of matches) {
    let [row] = await db
      .select()
      .from(products)
      .where(and(eq(products.store, m.store), eq(products.externalId, m.externalId)))
      .limit(1);
    if (!row) {
      // Fiecare ofertă nouă înseamnă o cerere la magazin: intră în aceeași limită pe oră ca produsele deschise.
      if (!openBudget(userId)) continue;
      [row] = await db
        .insert(products)
        .values({
          id: newId("p"),
          store: m.store,
          externalId: m.externalId,
          url: m.url,
          title: m.title,
          imageUrl: m.imageUrl,
          currency: m.store === "amazon" ? "EUR" : "RON",
        })
        .onConflictDoUpdate({ target: [products.store, products.externalId], set: { url: sql`excluded.url` } })
        .returning();
    }
    if (!row || row.variant) continue;
    const fresh = row.lastCheckedAt && Date.now() - row.lastCheckedAt.getTime() < 24 * 60 * MINUTE;
    if (!fresh && Date.now() - (offerKicks.get(row.id) ?? 0) > 30 * MINUTE) {
      offerKicks.set(row.id, Date.now());
      row = await markViewed(deps, row);
    }
    rows.push(row);
  }
  const found = await summaries(db, rows.map((r) => ({ product: r, addedAt: r.createdAt })), userId);
  const own = d.offers.map((o) => ({ ...o, productId: p.id, match: "own" as const }));
  const others: StoreOffer[] = found.map((s, i) => ({
    ...ownOffer(rows[i]!, s),
    tracked: false,
    productId: rows[i]!.id,
    title: rows[i]!.title,
    match: "name",
  }));
  return { ...d, offers: [...own, ...others] };
}

/** Câte produse noi poate deschide un cont pe oră (fiecare e o cerere la magazin). */
const OPEN_PER_HOUR = 60;
const opened = new Map<string, number[]>();
function openBudget(userId: string): boolean {
  const now = Date.now();
  const recent = (opened.get(userId) ?? []).filter((t) => now - t < 60 * MINUTE);
  if (recent.length >= OPEN_PER_HOUR) return false;
  recent.push(now);
  opened.set(userId, recent);
  return true;
}

/** Cât de multe produse „Trending” dăm odată. */
export const TRENDING_MAX = 48;

/**
 * Cele mai urmărite produse: câte conturi urmăresc fiecare, apoi cele adăugate mai recent. Doar numărul: nimic despre
 * cine le urmărește. Produsele scoase de pe site nu intră.
 */
export async function trendingFor(deps: AppDeps, userId: string, limit: number): Promise<TrendingProduct[]> {
  const counts = await deps.db
    .select({ productId: userProducts.productId, n: sql<number>`count(*)::int` })
    .from(userProducts)
    .innerJoin(products, eq(products.id, userProducts.productId))
    .where(ne(products.state, "gone"))
    .groupBy(userProducts.productId)
    .orderBy(desc(sql`count(*)`), desc(sql`max(${userProducts.addedAt})`))
    .limit(limit);
  if (!counts.length) return [];
  const ids = counts.map((c) => c.productId);
  const [rows, mine] = await Promise.all([
    deps.db.select().from(products).where(inArray(products.id, ids)),
    deps.db
      .select({ productId: userProducts.productId })
      .from(userProducts)
      .where(and(eq(userProducts.userId, userId), inArray(userProducts.productId, ids))),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const ordered = counts.flatMap((c) => (byId.has(c.productId) ? [{ product: byId.get(c.productId)!, addedAt: byId.get(c.productId)!.createdAt, n: c.n }] : []));
  const list = await summaries(deps.db, ordered, userId);
  const own = new Set(mine.map((m) => m.productId));
  return list.map((s, i) => ({ ...s, watchers: ordered[i]!.n, mine: own.has(s.id) }));
}

export async function listFor(deps: AppDeps, userId: string): Promise<ProductSummary[]> {
  return summaries(deps.db, await trackedRows(deps, userId), userId);
}

export async function statsFor(deps: AppDeps, userId: string): Promise<UserStats> {
  const items = await listFor(deps, userId);
  const checked = items.filter((p) => p.verdict && p.verdict.code !== "DATE_INSUFICIENTE");
  const savings = new Map<ProductSummary["currency"], number>();
  for (const p of checked) {
    const v = p.verdict!;
    if (v.code === "REALA" && v.normalBani != null && p.priceBani != null && v.normalBani > p.priceBani) {
      savings.set(p.currency, (savings.get(p.currency) ?? 0) + v.normalBani - p.priceBani);
    }
  }
  const [alerts] = await deps.db
    .select({ n: sql<number>`count(*)::int` })
    .from(watches)
    .where(and(eq(watches.userId, userId), eq(watches.active, true)));
  return {
    tracked: items.length,
    activeAlerts: alerts?.n ?? 0,
    discountsChecked: checked.length,
    misleadingCaught: checked.filter((p) => p.verdict!.code !== "REALA").length,
    realSavings: [...savings].map(([currency, bani]) => ({ currency, bani })),
  };
}

/** Exportul datelor contului (GDPR): produsele cu tot istoricul și alertele. */
export async function exportFor(deps: AppDeps, userId: string) {
  const rows = await trackedRows(deps, userId);
  const list = await summaries(deps.db, rows, userId);
  const history = await historyFor(deps.db, rows.map((r) => r.product.id));
  return {
    products: list.map((p) => ({ ...p, history: history.get(p.id)!.map(({ day, priceBani, listPriceBani }) => ({ day, priceBani, listPriceBani })) })),
    watches: await watchesFor(deps, userId),
  };
}

const toWatch = (w: typeof watches.$inferSelect): Watch => ({
  id: w.id,
  productId: w.productId,
  rule: w.rule,
  minDropPct: w.minDropPct,
  active: w.active,
  channels: w.channels,
  lastSentAt: w.lastSentAt?.toISOString() ?? null,
  createdAt: w.createdAt.toISOString(),
});

async function watchesFor(deps: AppDeps, userId: string): Promise<Watch[]> {
  const rows = await deps.db.select().from(watches).where(eq(watches.userId, userId)).orderBy(desc(watches.createdAt));
  return rows.map(toWatch);
}

/** Previzualizările linkurilor lipite, ținute un sfert de oră: nu cerem aceeași pagină de două ori. */
const previewCache = new Map<string, { at: number; result: SearchResult | null }>();
const PREVIEW_TTL = 15 * MINUTE;

export const productRoutes = (deps: AppDeps) => async (app: FastifyInstance) => {
  const { db } = deps;

  app.get("/products", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    return listFor(deps, me.id);
  });

  app.get<{ Querystring: { limit?: string } }>("/trending", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const limit = Math.min(Math.max(Number(req.query.limit) || TRENDING_MAX, 1), TRENDING_MAX);
    return trendingFor(deps, me.id, limit);
  });

  app.get<{ Params: { id: string } }>("/products/:id", async (req, reply) => {
    if (req.user) {
      const [row] = await trackedRows(deps, req.user.id, req.params.id);
      if (row) return withOffers(deps, await detail(db, row.product, row.addedAt, req.user.id), row.product, req.user.id);
    }
    if (!req.user) return reply.code(401).send({ error: "Conectează-te ca să continui." });
    // Orice alt produs se poate vedea cu cont, fără să-l urmărești: prețul și istoricul sunt ale magazinului, nu ale cuiva.
    const [any] = await db.select().from(products).where(eq(products.id, req.params.id)).limit(1);
    if (!any) return reply.code(404).send({ error: "Produsul nu există." });
    const viewed = await markViewed(deps, any);
    return { ...(await withOffers(deps, await detail(db, viewed, viewed.createdAt, req.user.id), viewed, req.user.id)), tracked: false };
  });

  /**
   * Pagina unui produs pe care nu-l urmărești (din catalog): îl creăm dacă nu există, fără să-l legăm de cont,
   * și îl citim acum dacă n-are preț recent. Întoarce ID-ul paginii.
   */
  app.post("/products/open", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const body = OpenProductInput.safeParse(req.body);
    if (!body.success) return reply.code(422).send({ error: "Alege un produs din căutare." });
    const parsed = parseProductUrl(body.data.url);
    if (!parsed || !adapterFor(parsed.canonicalUrl)) {
      return reply.code(422).send({ error: "Linkul nu pare o pagină de produs dintr-un magazin pe care îl putem verifica." });
    }
    let [product] = await db
      .select()
      .from(products)
      .where(and(eq(products.store, parsed.store), eq(products.externalId, parsed.externalId)))
      .limit(1);
    if (!product) {
      // Fiecare produs nou înseamnă o cerere la magazin: limităm câte poate deschide un cont pe oră.
      if (!openBudget(me.id)) return reply.code(429).send({ error: "Ai deschis multe produse noi. Mai încearcă peste puțin timp." });
      const [fromCatalog] = await db
        .select({ title: catalogItems.title, imageUrl: catalogItems.imageUrl })
        .from(catalogItems)
        .where(and(eq(catalogItems.store, parsed.store), eq(catalogItems.externalId, parsed.externalId)))
        .limit(1);
      [product] = await db
        .insert(products)
        .values({
          id: newId("p"),
          store: parsed.store,
          externalId: parsed.externalId,
          url: parsed.canonicalUrl,
          title: fromCatalog?.title ?? (body.data.title?.trim() || titleFromUrl(parsed.canonicalUrl) || "Produs nou"),
          imageUrl: fromCatalog?.imageUrl ?? null,
          currency: parsed.store === "amazon" ? "EUR" : "RON",
        })
        .onConflictDoUpdate({ target: [products.store, products.externalId], set: { url: sql`excluded.url` } })
        .returning();
    }
    await markViewed(deps, product!);
    return { id: product!.id };
  });

  /**
   * Căutarea după nume, în produsele urmărite (cu preț) și în catalogul din sitemap-uri (fără preț până îl deschide
   * cineva). Cuvintele trec prin sinonime și rădăcini (`parseQuery`), rezultatele se ordonează după potrivire
   * (`scoreTitle`): cuvinte întregi, tipul cerut, accesoriile la coadă. `all=1`: până la 200, pentru pagina cu
   * filtre; altfel primele 8, pentru lista de sub câmp.
   */
  app.get<{ Querystring: { q?: string; all?: string } }>("/search", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    // Bara de căutare nu trimite cuvinte vulgare; dacă vin totuși (direct la API), răspundem cu avertismentul.
    if (isProfane(req.query.q ?? "")) return reply.code(400).send({ error: PROFANITY_WARNING });
    const query = parseQuery(req.query.q ?? "");
    if (!query.required.length && !query.condition) return [];
    const wanted = (c: Condition) =>
      !query.condition || (query.condition === "open_box" ? c === "open_box" : c === "refurbished" || c === "used");
    // Doar „resigilate”, fără alt cuvânt: n-avem după ce ordona numele, deci cele scurte întâi.
    const rate = (title: string, c: Condition, known: { kind: string | null; size: TitleSize | null }) => {
      if (!wanted(c)) return 0;
      const score = query.terms.length ? scoreTitle(title, query, known) : 50 - title.length / 40;
      // Cele noi puțin mai sus, dacă n-a cerut anume altceva.
      return score > 0 && c !== "new" && !query.condition ? Math.max(score - 2, 0.1) : score;
    };
    const limit = req.query.all === "1" ? 200 : 8;
    const stores = UserSettings.safeParse(me.settings).data?.preferences.stores ?? [];

    // Un termen e găsit când apare oricare dintre variantele lui (de exemplu „shoes” → „pantof”, „adidas”…).
    const tracked = await db
      .select()
      .from(products)
      .where(
        and(
          ...query.required.map((t) =>
            or(...t.alts.map((a) => sql`translate(lower(${products.title}), 'ăâîșşțţ', 'aaisstt') like ${`%${likeSafe(a.replace("$", ""))}%`}`)),
          ),
          stores.length ? inArray(products.store, stores) : undefined,
          sql`${products.state} <> 'gone'`,
        ),
      )
      .orderBy(desc(products.lastCheckedAt))
      .limit(500);

    // În catalog căutăm începutul cuvintelor („lego” găsește „LEGO Technic”, nu „Elegoo”), cu indexul de trigrame.
    const wordLike = (a: string) =>
      a.endsWith("$")
        ? or(sql`${catalogItems.search} like ${`% ${likeSafe(a.slice(0, -1))} %`}`, sql`${catalogItems.search} like ${`% ${likeSafe(a.slice(0, -1))}`}`)
        : sql`${catalogItems.search} like ${`% ${likeSafe(a)}%`}`;
    const catalogStores = stores.length ? stores.filter((s) => LIVE_STORES.includes(s)) : [...LIVE_STORES];
    // `|| ''` ține filtrul de magazine departe de indexul cheii primare: altfel baza îl parcurge pe tot (milioane de
    // rânduri), deși cuvintele căutate aleg deja puține produse. „shoes” scade de la 6 secunde la 2,5.
    const inStores = inArray(sql`(${catalogItems.store} || '')`, catalogStores);
    const inCatalog = (extra?: SQL) =>
      db
        .select()
        .from(catalogItems)
        .where(and(...query.required.map((t) => or(...t.alts.map(wordLike))), extra, inStores))
        // Candidații cei mai scurți întâi (de obicei produsul, nu accesoriul lui); ordinea finală o dă scorul.
        .orderBy(sql`length(${catalogItems.title})`)
        .limit(CANDIDATES);
    // Starea cerută nu se vede mereu în nume (Flip: tot ce vinde e recondiționat), deci o căutăm și după magazin.
    const ofCondition =
      query.condition === "open_box"
        ? sql`${catalogItems.search} like '% resigilat%'`
        : query.condition
          ? or(
              inArray(catalogItems.store, catalogStores.filter(hasGrades)),
              sql`${catalogItems.search} like '% reconditionat%'`,
              sql`${catalogItems.search} like '% refurbished%'`,
              sql`${catalogItems.search} like '% second hand%'`,
            )
          : undefined;
    const kinds = query.terms.filter((t) => t.kind && !query.required.includes(t));
    // Mărimea cerută, cum apare în nume: „42”, „42 5” sau „425” (Forit).
    const digits = query.size?.label.match(/^(\d{1,2})(\.5)?/);
    const sizeLike = digits
      ? digits[2]
        ? or(sql`${catalogItems.search} like ${`% ${digits[1]} 5%`}`, sql`${catalogItems.search} like ${`% ${digits[1]}5%`}`)
        : or(sql`${catalogItems.search} like ${`% ${digits[1]} %`}`, sql`${catalogItems.search} like ${`% ${digits[1]}`}`)
      : undefined;
    const [fromCatalog, ofKind, ofSize] = await Promise.all([
      inCatalog(ofCondition),
      // Cu un cuvânt de tip („telefon samsung”): și numele care îl conțin, ca să nu se piardă printre ceilalți candidați.
      kinds.length ? inCatalog(and(ofCondition, or(...kinds.flatMap((t) => t.alts.map(wordLike))))) : Promise.resolve([]),
      // Cu o mărime („pantofi 42”): și numele care o au, altfel se pierd printre miile de pantofi.
      sizeLike ? inCatalog(and(ofCondition, sizeLike)) : Promise.resolve([]),
    ]);

    const today = todayRo();
    const history = await historyFor(db, tracked.map((p) => p.id), addDays(today, -7));
    const scored: Scored[] = [];
    const shown = new Set<string>();
    for (const p of tracked) {
      const kind = kindFor(p.store, p.title);
      const size = sizeInTitle(p.title, kind, p.store);
      const score = rate(p.title, conditionFor(p), { kind, size });
      if (score <= 0) continue;
      const r = asPage(asSearchResult(p, history.get(p.id)!));
      // Mai multe stări ale aceluiași dispozitiv (Flip) sunt un singur rezultat.
      if (shown.has(`${r.store}:${r.externalId}`)) continue;
      shown.add(`${r.store}:${r.externalId}`);
      // Cu preț citit: puțin mai sus decât același nume din catalog.
      scored.push({ r: { ...r, category: r.category ?? kind, brand: brandOf(p.title), source: "tracked" }, score: score + 2, size });
    }
    // Același nume la același magazin (mărimi sau culori ca produse separate) apare o singură dată.
    const names = new Set(tracked.map((p) => `${p.store}|${p.title.toLowerCase()}`));
    for (const c of [...ofSize, ...ofKind, ...fromCatalog]) {
      const key = `${c.store}:${c.externalId}`;
      const name = `${c.store}|${c.title.toLowerCase()}`;
      if (shown.has(key) || names.has(name)) continue;
      names.add(name);
      const condition = conditionOf(c.store, c.title);
      const kind = kindFor(c.store, c.title);
      const size = sizeInTitle(c.title, kind, c.store);
      const score = rate(c.title, condition, { kind, size });
      if (score <= 0) continue;
      shown.add(key);
      scored.push({
        score,
        size,
        r: {
          store: c.store,
          externalId: c.externalId,
          url: c.url,
          title: c.title,
          priceBani: null,
          currency: c.store === "amazon" ? "EUR" : "RON",
          imageUrl: c.imageUrl,
          category: kind,
          brand: brandOf(c.title),
          condition,
          color: null,
          listPriceBani: null,
          source: "catalog",
        },
      });
    }
    return groupSizes(scored)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.r);
  });

  /** Ce știm despre un link lipit înainte de a-l urmări: titlul, prețul și mărimile. Citește pagina acum. */
  app.get<{ Querystring: { url?: string } }>("/preview", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const parsed = parseProductUrl(req.query.url ?? "");
    if (!parsed || !adapterFor(parsed.canonicalUrl)) return null;
    const key = parsed.canonicalUrl;
    const cached = previewCache.get(key);
    if (cached && Date.now() - cached.at < PREVIEW_TTL) return cached.result;
    try {
      const r = await scrapeProduct(deps.worker.fetcher, parsed.canonicalUrl);
      const result: SearchResult | null = r.ok
        ? {
            store: parsed.store,
            externalId: parsed.externalId,
            url: parsed.canonicalUrl,
            title: r.product.title,
            priceBani: r.product.inStock === false ? null : r.product.priceBani,
            lastPriceBani: r.product.inStock === false && !r.product.otherVariantPrice ? r.product.priceBani : null,
            currency: parsed.store === "amazon" ? "EUR" : "RON",
            imageUrl: r.product.imageUrl ?? null,
            condition: r.product.condition,
            variants:
              r.product.variants.length > (hasGrades(parsed.store) ? 0 : 1)
                ? r.product.variants.map((v) => ({ label: v.label, url: v.url ?? parsed.canonicalUrl, priceBani: v.priceBani, inStock: v.inStock }))
                : undefined,
            category: null,
            color: null,
            listPriceBani: STORE_DATA[parsed.store].listPrice ? r.product.listPriceBani : null,
          }
        : null;
      previewCache.set(key, { at: Date.now(), result });
      return result;
    } catch (e) {
      // Magazinul nu răspunde acum: utilizatorul poate adăuga produsul oricum; îl citim la reîncercare.
      if (!(e instanceof BlockedError)) req.log.warn(e);
      return null;
    }
  });

  app.post("/products", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const body = AddProductInput.safeParse(req.body);
    if (!body.success) return reply.code(422).send({ error: "Alege un produs din căutare." });
    const parsed = parseProductUrl(body.data.url);
    if (!parsed) {
      return reply.code(422).send({ error: "Linkul nu pare o pagină de produs dintr-un magazin pe care îl putem verifica." });
    }
    if (!adapterFor(parsed.canonicalUrl)) {
      return reply.code(422).send({ error: `Încă nu putem citi prețurile de la ${STORE_NAME[parsed.store]}. Încearcă alt magazin.` });
    }
    // Fiecare stare are prețul ei: urmărită fără stare, o schimbare de stoc ar arăta ca o reducere.
    if (needsGrade(parsed)) {
      return reply.code(422).send({ error: "Produsul se vinde în mai multe stări, fiecare cu prețul ei. Deschide-i pagina și alege starea." });
    }

    let [product] = await db
      .select()
      .from(products)
      .where(and(eq(products.store, parsed.store), eq(products.externalId, parsed.externalId)))
      .limit(1);
    if (product) {
      const [already] = await db
        .select()
        .from(userProducts)
        .where(and(eq(userProducts.userId, me.id), eq(userProducts.productId, product.id)))
        .limit(1);
      if (already) {
        return reply
          .code(409)
          .send({ error: product.variant ? "Urmărești deja mărimea asta." : "Urmărești deja produsul ăsta.", existingId: product.id });
      }
    } else {
      [product] = await db
        .insert(products)
        .values({
          id: newId("p"),
          store: parsed.store,
          externalId: parsed.externalId,
          url: parsed.canonicalUrl,
          title: body.data.title?.trim() || titleFromUrl(body.data.url) || "Produs nou",
          currency: parsed.store === "amazon" ? "EUR" : "RON",
          variant: formatVariant(body.data.variant),
        })
        // Doi utilizatori care adaugă același produs în aceeași clipă primesc același rând.
        .onConflictDoUpdate({ target: [products.store, products.externalId], set: { url: sql`excluded.url` } })
        .returning();
    }
    const [link] = await db.insert(userProducts).values({ userId: me.id, productId: product!.id }).returning();
    // Un produs nou (sau unul pe care nu-l mai urmărea nimeni) se citește acum, nu peste o zi.
    if (product!.state === "queued" || (product!.lastCheckedAt?.getTime() ?? 0) < Date.now() - 12 * 60 * MINUTE) {
      [product] = await db.update(products).set({ nextCheckAt: new Date() }).where(eq(products.id, product!.id)).returning();
    }
    deps.worker.kick(product!.id);
    const [summary] = await summaries(db, [{ product: product!, addedAt: link!.addedAt }], me.id);
    return reply.code(201).send(summary);
  });

  app.post<{ Params: { id: string } }>("/products/:id/refresh", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const [row] = await trackedRows(deps, me.id, req.params.id);
    if (!row) return reply.code(404).send({ error: "Produsul nu există." });
    let p: ProductRow = row.product;
    // Un magazin care ne-a blocat se reîncearcă singur la ora stabilită; un produs scos de pe site nu are ce verifica.
    const recent = p.lastCheckedAt && Date.now() - p.lastCheckedAt.getTime() < MANUAL_REFRESH_GAP;
    if (p.state !== "blocked" && p.state !== "gone" && p.state !== "fetching" && !recent) {
      [p] = (await db.update(products).set({ state: "queued", nextCheckAt: new Date() }).where(eq(products.id, p.id)).returning()) as [ProductRow];
      deps.worker.kick(p.id);
    }
    const [summary] = await summaries(db, [{ product: p, addedAt: row.addedAt }], me.id);
    return reply.code(202).send(summary);
  });

  app.delete<{ Params: { id: string } }>("/products/:id", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    // Istoricul produsului rămâne pentru ceilalți care îl urmăresc; utilizatorul pierde doar legătura și alerta.
    await db.delete(watches).where(and(eq(watches.userId, me.id), eq(watches.productId, req.params.id)));
    await db.delete(userProducts).where(and(eq(userProducts.userId, me.id), eq(userProducts.productId, req.params.id)));
    return reply.code(204).send();
  });

  app.get("/watches", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    return watchesFor(deps, me.id);
  });

  /** Câte o alertă pe produs: o creează sau o înlocuiește. */
  app.put("/watches", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const body = UpsertWatchInput.safeParse(req.body);
    if (!body.success) return reply.code(422).send({ error: "Alertă invalidă." });
    const [tracked] = await trackedRows(deps, me.id, body.data.productId);
    if (!tracked) return reply.code(404).send({ error: "Produsul nu există." });
    const [w] = await db
      .insert(watches)
      .values({
        id: newId("w"),
        userId: me.id,
        productId: body.data.productId,
        rule: body.data.rule,
        minDropPct: body.data.minDropPct,
        channels: body.data.channels,
      })
      .onConflictDoUpdate({
        target: [watches.userId, watches.productId],
        set: { rule: body.data.rule, minDropPct: body.data.minDropPct, channels: body.data.channels, active: true },
      })
      .returning();
    return toWatch(w!);
  });

  app.patch<{ Params: { id: string } }>("/watches/:id", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const body = z.object({ active: z.boolean() }).safeParse(req.body);
    if (!body.success) return reply.code(422).send({ error: "Alertă invalidă." });
    const [w] = await db
      .update(watches)
      .set({ active: body.data.active })
      .where(and(eq(watches.id, req.params.id), eq(watches.userId, me.id)))
      .returning();
    return w ? toWatch(w) : reply.code(404).send({ error: "Alerta nu există." });
  });

  app.delete<{ Params: { id: string } }>("/watches/:id", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    await db.delete(watches).where(and(eq(watches.id, req.params.id), eq(watches.userId, me.id)));
    return reply.code(204).send();
  });


};
