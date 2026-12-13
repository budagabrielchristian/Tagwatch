import { PoliteFetcher } from "./fetcher.ts";
import { carrefour } from "./stores/carrefour.ts";
import { elefant } from "./stores/elefant.ts";
import { epantofi } from "./stores/epantofi.ts";
import { forit } from "./stores/forit.ts";
import { itgalaxy } from "./stores/itgalaxy.ts";
import { jysk } from "./stores/jysk.ts";
import { f64 } from "./stores/f64.ts";
import { mobexpert } from "./stores/mobexpert.ts";
import { notino } from "./stores/notino.ts";
import { ozone } from "./stores/ozone.ts";
import { SIMPLE_ADAPTERS } from "./stores/simple.ts";
import type { Lane, Priority } from "./fetcher.ts";
import { conditionOf } from "../../shared/src/condition.ts";
import { jsonLdCondition, jsonLdImage } from "./jsonld.ts";
import { metaContent } from "./stores/common.ts";
import { ParseError, type ScrapedProduct, type StoreAdapter } from "./types.ts";

export { BlockedError, DisallowedError, PoliteFetcher, DEFAULT_USER_AGENT, type Lane, type Priority } from "./fetcher.ts";
export { parseRobots } from "./robots.ts";
export { parseSitemap, parseSitemapEntries, parseSitemapEntriesAsync, type SitemapEntry } from "./sitemap.ts";
export { discoverProducts, STORE_ORIGIN } from "./discover.ts";
export { parseRoPrice, parseDecimalPrice } from "./money.ts";
export { jsonLdImage, jsonLdOffers, productFromJsonLd } from "./jsonld.ts";
export { ParseError } from "./types.ts";
export type { ScrapedProduct, ScraperStore, StoreAdapter } from "./types.ts";

/**
 * itGalaxy blochează robotul nostru (403); parserul rămâne pentru când primim acces.
 * About You nu e în listă: robotului îi trimite pagina fără produs (doar meniul), deci nu-i putem citi prețul.
 * Parserul lui rămâne (`./stores/aboutyou.ts`) pentru când primim acces.
 * epantofi nu e în listă: regulamentul lui permite informațiile despre produse doar în scop personal, altfel cu acord
 * scris (docs/surse-scraping.md, „Doar cu acordul lor”). Parserul rămâne (`./stores/epantofi.ts`) pentru când primim acordul.
 * Ordinea nu contează: fiecare magazin recunoaște doar linkurile lui.
 */
export const STORES: readonly StoreAdapter[] = [forit, itgalaxy, elefant, notino, carrefour, jysk, ozone, f64, mobexpert, ...SIMPLE_ADAPTERS];

/** Magazinul și ID-ul unui link de produs; null dacă nu e un magazin suportat. */
export function adapterFor(url: string): { adapter: StoreAdapter; id: string } | null {
  for (const adapter of STORES) {
    const id = adapter.productId(url);
    if (id) return { adapter, id };
  }
  return null;
}

export type ScrapeOutcome =
  | { ok: true; product: ScrapedProduct }
  /** 404/410: produsul nu mai există. */
  | { ok: false; reason: "gone"; status: number };

/** Verifică un produs: cere pagina (respectând regulile) și o citește. */
export async function scrapeProduct(
  fetcher: PoliteFetcher,
  url: string,
  opts: { priority?: Priority; lane?: Lane } = {},
): Promise<ScrapeOutcome> {
  const match = adapterFor(url);
  if (!match) throw new Error(`Magazin nesuportat: ${url}`);
  const page = await fetcher.get(url, { priority: opts.priority, lane: opts.lane });
  if (page.status === 404 || page.status === 410) return { ok: false, reason: "gone", status: page.status };
  if (page.status >= 400) throw new ParseError(match.adapter.id, url, `răspuns ${page.status}`);
  const product = match.adapter.parse(page.html, url);
  return {
    ok: true,
    product: {
      ...product,
      imageUrl: product.imageUrl ?? productImage(page.html, url),
      condition: conditionOf(product.store, product.title, jsonLdCondition(page.html)),
    },
  };
}

/**
 * Adresa pozei principale: din JSON-LD, altfel din `og:image`. Păstrăm doar adresa (https, pe serverul magazinului),
 * nu copiem poza.
 */
export function productImage(html: string, pageUrl: string): string | null {
  const raw = jsonLdImage(html) ?? metaContent(html, "og:image") ?? metaContent(html, "og:image:secure_url");
  if (!raw) return null;
  try {
    const u = new URL(raw.replace(/^\/\//, "https://"), pageUrl);
    if (u.protocol === "http:") u.protocol = "https:";
    return u.protocol === "https:" && u.href.length <= 1000 ? u.href : null;
  } catch {
    return null;
  }
}
