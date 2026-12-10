import { decodeEntities } from "./stores/common.ts";

export interface Sitemap {
  /** `sitemapindex`: alte sitemap-uri de citit. */
  sitemaps: string[];
  /** `urlset`: pagini. */
  urls: string[];
}

/** Citește un sitemap XML. Ajunge un regex: formatul e fix și nu avem nevoie de restul câmpurilor. */
export function parseSitemap(xml: string): Sitemap {
  const locs = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => decodeEntities(m[1]!));
  return /<sitemapindex[\s>]/.test(xml) ? { sitemaps: locs, urls: [] } : { sitemaps: [], urls: locs };
}
