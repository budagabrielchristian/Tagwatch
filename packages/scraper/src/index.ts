import { PoliteFetcher } from "./fetcher.ts";
import { aboutyou } from "./stores/aboutyou.ts";
import { carrefour } from "./stores/carrefour.ts";
import { elefant } from "./stores/elefant.ts";
import { epantofi } from "./stores/epantofi.ts";
import { forit } from "./stores/forit.ts";
import { itgalaxy } from "./stores/itgalaxy.ts";
import { jysk } from "./stores/jysk.ts";
import { notino } from "./stores/notino.ts";
import { ParseError, type ScrapedProduct, type StoreAdapter } from "./types.ts";

export { BlockedError, DisallowedError, PoliteFetcher, DEFAULT_USER_AGENT } from "./fetcher.ts";
export { parseRobots } from "./robots.ts";
export { parseSitemap } from "./sitemap.ts";
export { discoverProducts, STORE_ORIGIN } from "./discover.ts";
export { parseRoPrice, parseDecimalPrice } from "./money.ts";
export { jsonLdOffers, productFromJsonLd } from "./jsonld.ts";
export { ParseError } from "./types.ts";
export type { ScrapedProduct, ScraperStore, StoreAdapter } from "./types.ts";

/**
 * itGalaxy blochează robotul nostru (403); parserul rămâne pentru când primim acces.
 * Ordinea nu contează: fiecare magazin recunoaște doar linkurile lui.
 */
export const STORES: readonly StoreAdapter[] = [forit, itgalaxy, elefant, notino, carrefour, aboutyou, epantofi, jysk];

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
export async function scrapeProduct(fetcher: PoliteFetcher, url: string): Promise<ScrapeOutcome> {
  const match = adapterFor(url);
  if (!match) throw new Error(`Magazin nesuportat: ${url}`);
  const page = await fetcher.get(url);
  if (page.status === 404 || page.status === 410) return { ok: false, reason: "gone", status: page.status };
  if (page.status >= 400) throw new ParseError(match.adapter.id, url, `răspuns ${page.status}`);
  return { ok: true, product: match.adapter.parse(page.html, url) };
}
