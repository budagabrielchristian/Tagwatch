import { decodeEntities } from "./stores/common.ts";

export interface Sitemap {
  /** `sitemapindex`: alte sitemap-uri de citit. */
  sitemaps: string[];
  /** `urlset`: pagini. */
  urls: string[];
}

/**
 * Citește un sitemap XML sau text (un link pe linie, cum are About You).
 * Ajunge un regex: formatul e fix și nu avem nevoie de restul câmpurilor.
 */
export function parseSitemap(xml: string): Sitemap {
  if (!/<(urlset|sitemapindex)[\s>]/.test(xml)) {
    // Sitemap text: o linie citită pe jumătate (când citim doar începutul fișierului) nu e un link întreg, deci o lăsăm.
    const lines = xml.split(/\r?\n/).map((l) => l.trim());
    if (!xml.endsWith("\n")) lines.pop();
    return { sitemaps: [], urls: lines.filter((l) => /^https?:\/\//.test(l)) };
  }
  const locs = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => decodeEntities(m[1]!));
  return /<sitemapindex[\s>]/.test(xml) ? { sitemaps: locs, urls: [] } : { sitemaps: [], urls: locs };
}
