import { productFromJsonLd } from "../jsonld.ts";
import { ParseError, type ScrapedProduct, type ScraperStore } from "../types.ts";

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

function metaContent(html: string, property: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]*content=["']([^"']*)["']`, "i");
  return html.match(re)?.[1] ?? null;
}

/**
 * Partea comună: titlul, prețul, moneda și stocul din JSON-LD; fiecare magazin adaugă prețul tăiat.
 */
export function baseProduct(
  store: ScraperStore,
  externalId: string,
  html: string,
  url: string,
  listPriceBani: number | null,
): ScrapedProduct {
  const ld = productFromJsonLd(html);
  if (!ld || ld.priceBani === null) throw new ParseError(store, url, "pagina nu are preț în datele structurate");

  const title = decodeEntities(ld.name ?? metaContent(html, "og:title") ?? "").replace(/\s+/g, " ").trim();
  if (!title) throw new ParseError(store, url, "pagina nu are titlu");

  return {
    store,
    externalId,
    url,
    title,
    currency: ld.currency ?? "RON",
    priceBani: ld.priceBani,
    // Un preț „tăiat” mai mic sau egal cu prețul de acum nu e o reducere.
    listPriceBani: listPriceBani !== null && listPriceBani > ld.priceBani ? listPriceBani : null,
    inStock: ld.inStock ?? false,
    sku: ld.sku,
  };
}
