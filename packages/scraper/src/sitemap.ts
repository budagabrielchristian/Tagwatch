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

export interface SitemapEntry {
  url: string;
  /** Numele produsului, când sitemap-ul îl dă (Shopify: `<image:title>`); altfel null. */
  title: string | null;
  /** Prima poză (`<image:loc>`, doar https), pe serverul magazinului; altfel null. */
  imageUrl: string | null;
}

/** Ca `parseSitemap`, dar cu numele produsului pentru fiecare link, când există. */
export function parseSitemapEntries(xml: string): { sitemaps: string[]; entries: SitemapEntry[] } {
  if (!/<urlset[\s>]/.test(xml)) {
    const map = parseSitemap(xml);
    return { sitemaps: map.sitemaps, entries: map.urls.map((url) => ({ url, title: null, imageUrl: null })) };
  }
  const entries: SitemapEntry[] = [];
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = m[1]!.match(/<loc>\s*([^<]+?)\s*<\/loc>/)?.[1];
    if (!loc) continue;
    const title = m[1]!.match(/<image:title>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/image:title>/)?.[1];
    const image = m[1]!.match(/<image:loc>\s*(?:<!\[CDATA\[)?\s*(https:\/\/[^<\]\s]+)/)?.[1];
    entries.push({
      url: decodeEntities(loc),
      title: title ? decodeEntities(title).trim() || null : null,
      imageUrl: image ? decodeEntities(image) : null,
    });
  }
  return { sitemaps: [], entries };
}
