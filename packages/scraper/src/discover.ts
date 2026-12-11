import type { PoliteFetcher } from "./fetcher.ts";
import { parseRobots } from "./robots.ts";
import { parseSitemap } from "./sitemap.ts";
import { SIMPLE_ORIGINS } from "./stores/simple.ts";
import type { ScraperStore, StoreAdapter } from "./types.ts";

/** Adresa fiecărui magazin, de unde pornim: robots.txt → sitemap-uri → pagini de produs. */
export const STORE_ORIGIN: Record<ScraperStore, string> = {
  forit: "https://www.forit.ro",
  itgalaxy: "https://www.itgalaxy.ro",
  elefant: "https://www.elefant.ro",
  notino: "https://www.notino.ro",
  carrefour: "https://carrefour.ro",
  aboutyou: "https://www.aboutyou.ro",
  epantofi: "https://epantofi.ro",
  jysk: "https://jysk.ro",
  ozone: "https://www.ozone.ro",
  f64: "https://www.f64.ro",
  mobexpert: "https://mobexpert.ro",
  ...SIMPLE_ORIGINS,
};

/** Sitemap-urile cu produse au de obicei asta în nume; le citim întâi pe ele. */
const PRODUCT_HINT = /product|produs/i;
/** Numele fișierului fără „sitemap” (care conține „item” și ar potrivi orice). */
const isProductMap = (url: string) => PRODUCT_HINT.test(url.split("/").pop()!.replace(/sitemap/gi, ""));

/**
 * Găsește linkuri de produs dintr-un magazin, doar prin sitemap-urile declarate în robots.txt.
 * Fără căutare și fără filtre (le interzic robots.txt-urile). Citește cel mult `maxSitemaps` fișiere.
 */
export async function discoverProducts(
  fetcher: PoliteFetcher,
  adapter: StoreAdapter,
  opts: { limit?: number; maxSitemaps?: number } = {},
): Promise<string[]> {
  const limit = opts.limit ?? 5;
  const maxSitemaps = opts.maxSitemaps ?? 6;
  const origin = STORE_ORIGIN[adapter.id];
  const robots = await fetcher.get(`${origin}/robots.txt`);
  const queue = robots.status === 200 ? parseRobots(robots.html, "TagwatchBot").sitemaps : [];
  if (!queue.length) queue.push(`${origin}/sitemap.xml`);

  const found = new Set<string>();
  let read = 0;
  while (queue.length && read < maxSitemaps && found.size < limit) {
    // Sitemap-urile de produse înaintea celor de categorii sau articole; arhivele .gz nu le citim.
    queue.sort((a, b) => Number(isProductMap(b)) - Number(isProductMap(a)));
    const next = queue.shift()!;
    if (next.endsWith(".gz")) continue;
    read++;
    // Primii 2 MB ajung: au mii de linkuri, iar restul fișierului nu-l mai descărcăm.
    const page = await fetcher.get(next, { partialBytes: 2 * 1024 * 1024 });
    if (page.status !== 200) continue;
    const map = parseSitemap(page.html);
    queue.push(...map.sitemaps);
    for (const url of map.urls) {
      if (adapter.productId(url)) found.add(url);
      if (found.size >= limit) break;
    }
  }
  return [...found];
}
