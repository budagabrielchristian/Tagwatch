import {
  addDays,
  computeVerdict,
  conditionOf,
  hasGrades,
  kindOf,
  needsGrade,
  STORE_DATA,
  type Condition,
  type PricePoint,
  type ProductDetail,
  type ProductSummary,
  type SearchResult,
  type StoreOffer,
} from "@tagwatch/shared";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { pricePoints, products, watches } from "./db/schema.ts";
import { todayRo } from "./time.ts";

export type ProductRow = typeof products.$inferSelect;
type PointRow = typeof pricePoints.$inferSelect;

/** Câte zile de istoric trebuie pentru verdict: 90 de zile înainte de o reducere care poate dura 60. */
const SUMMARY_DAYS = 160;

/** Istoricul pe produse, din ziua `from` încolo (toată istoria când lipsește). */
export async function historyFor(db: Db, ids: string[], from?: string): Promise<Map<string, PointRow[]>> {
  const out = new Map<string, PointRow[]>(ids.map((id) => [id, []]));
  if (!ids.length) return out;
  const rows = await db
    .select()
    .from(pricePoints)
    .where(from ? and(inArray(pricePoints.productId, ids), gte(pricePoints.day, from)) : inArray(pricePoints.productId, ids))
    .orderBy(asc(pricePoints.day));
  for (const r of rows) out.get(r.productId)!.push(r);
  return out;
}

const toPoint = (r: PointRow): PricePoint => ({ day: r.day, priceBani: r.priceBani, listPriceBani: r.listPriceBani });

export function summarize(p: ProductRow, points: PointRow[], watching: boolean, addedAt: Date, today = todayRo()): ProductSummary {
  const history = points.map(toPoint);
  const last = points.at(-1);
  const isToday = last?.day === today;
  const priceBani = last?.priceBani ?? null;
  const prev30 = history
    .filter((d) => d.day >= addDays(today, -30) && d.day <= addDays(today, -1))
    .map((d) => d.priceBani)
    .filter((v): v is number => v != null);
  // Stocul: din ultima citire; „nu există date” la magazinele care nu-l spun.
  const inStock = p.state === "gone" ? false : !STORE_DATA[p.store].stock ? null : last ? (last.inStock ?? last.priceBani != null) : null;
  return {
    id: p.id,
    store: p.store,
    externalId: p.externalId,
    url: p.url,
    title: p.title,
    currency: p.currency,
    priceBani,
    listPriceBani: isToday ? (last?.listPriceBani ?? null) : null,
    previousPriceBani: points.at(-2)?.priceBani ?? null,
    lastPriceBani: lastPrice(p, history),
    inStock,
    min30Bani: prev30.length ? Math.min(...prev30) : null,
    spark: sparkline(history, today),
    verdict: p.state === "gone" ? null : computeVerdict(history, today),
    watching,
    scrape: p.state,
    lastCheckedAt: p.lastCheckedAt?.toISOString() ?? null,
    retryAt: p.state === "blocked" ? p.nextCheckAt.toISOString() : null,
    addedAt: addedAt.toISOString(),
    // Adresa pozei de pe serverul magazinului (n-o copiem).
    imageUrl: p.imageUrl,
    variant: p.variant,
    condition: conditionFor(p),
    category: kindOf(p.title),
  };
}

/** La produsele fără stoc: prețul afișat acum de magazin sau, dacă nu afișează unul, ultimul din istoric. */
function lastPrice(p: ProductRow, history: PricePoint[]): number | null {
  const last = history.at(-1);
  if (!last || last.priceBani != null) return null;
  return p.soldOutPriceBani ?? history.findLast((h) => h.priceBani != null)?.priceBani ?? null;
}

/** Starea citită din pagină sau, până la prima citire, cea dedusă din magazin și nume. */
export const conditionFor = (p: Pick<ProductRow, "store" | "title" | "condition">): Condition => p.condition ?? conditionOf(p.store, p.title);

/** Ultimele 30 de zile, câte un preț pe zi; zilele fără citire iau prețul zilei dinainte. */
function sparkline(history: PricePoint[], today: string): (number | null)[] {
  if (!history.length) return [];
  const byDay = new Map(history.map((h) => [h.day, h.priceBani]));
  const first = history[0]!.day;
  const out: (number | null)[] = [];
  let carry: number | null = null;
  for (let i = 29; i >= 0; i--) {
    const day = addDays(today, -i);
    if (day < first) continue;
    if (byDay.has(day)) carry = byDay.get(day)!;
    out.push(carry);
  }
  return out;
}

/** Oferta magazinului urmărit. Ofertele altor magazine vin când potrivim produsele după codul de bare. */
export function ownOffer(p: ProductRow, s: ProductSummary): StoreOffer {
  // Pagina Flip fără o stare aleasă: prețul e al celei mai ieftine stări în stoc, deci și linkul, și eticheta.
  const cheapest = needsGrade(p)
    ? p.variants?.filter((v) => v.inStock && v.priceBani === s.priceBani)[0]
    : undefined;
  return {
    store: p.store,
    condition: s.condition,
    grade: hasGrades(p.store) ? (cheapest?.label ?? p.variant ?? undefined) : undefined,
    url: cheapest?.url ?? p.url,
    priceBani: s.priceBani,
    lastPriceBani: s.lastPriceBani,
    currency: p.currency,
    inStock: s.inStock,
    lastCheckedAt: s.lastCheckedAt,
    state: p.state === "blocked" ? "blocked" : p.state === "gone" ? "gone" : "ok",
    retryAt: s.retryAt,
    tracked: true,
  };
}

export async function summaries(
  db: Db,
  rows: { product: ProductRow; addedAt: Date }[],
  userId: string | null,
): Promise<ProductSummary[]> {
  const ids = rows.map((r) => r.product.id);
  const today = todayRo();
  const [history, watched] = await Promise.all([
    historyFor(db, ids, addDays(today, -SUMMARY_DAYS)),
    userId && ids.length
      ? db
          .select({ productId: watches.productId })
          .from(watches)
          .where(and(eq(watches.userId, userId), eq(watches.active, true), inArray(watches.productId, ids)))
      : Promise.resolve([]),
  ]);
  const watching = new Set(watched.map((w) => w.productId));
  return rows.map((r) => summarize(r.product, history.get(r.product.id)!, watching.has(r.product.id), r.addedAt, today));
}

export async function detail(db: Db, product: ProductRow, addedAt: Date, userId: string | null): Promise<ProductDetail> {
  const [history, [s]] = await Promise.all([historyFor(db, [product.id]), summaries(db, [{ product, addedAt }], userId)]);
  return {
    ...s!,
    history: history.get(product.id)!.map(toPoint),
    offers: [ownOffer(product, s!)],
    variants: product.variants?.length ? product.variants : undefined,
  };
}

/** Un produs din bază, ca rezultat de căutare. */
export function asSearchResult(p: ProductRow, history: PointRow[]): SearchResult {
  const last = history.at(-1);
  return {
    store: p.store,
    externalId: p.externalId,
    url: p.url,
    title: p.title,
    priceBani: last?.priceBani ?? null,
    lastPriceBani: lastPrice(p, history),
    currency: p.currency,
    imageUrl: p.imageUrl,
    variants: p.variants?.length ? p.variants : undefined,
    category: null,
    color: null,
    listPriceBani: last?.listPriceBani ?? null,
    condition: conditionFor(p),
  };
}

/** „38” → „mărimea 38”; „50 ml” rămâne așa. Scraper-ul nu știe categoria, așa că ne uităm la etichetă. */
export function formatVariant(label: string | null | undefined): string | null {
  if (!label) return null;
  const size = /^(\d{2}([.,]5|½| ?\d\/\d)?|\d{2}\/\d{2}|X{0,3}S|M|X{0,3}L|\d?XL)$/i.test(label.trim());
  return size ? `mărimea ${label.trim()}` : label.trim();
}
