import { jsonLdBlocks } from "../jsonld.ts";
import { parseDecimalPrice } from "../money.ts";
import { ParseError, type ScrapedProduct } from "../types.ts";
import { cleanTitle } from "./common.ts";

/** Prețul de acum al fiecărei variante, din datele paginii (`price_range`). */
const FINAL_PRICE =
  /"price_range":\[0,\{"l30d_minimum":\[0,(?:[\d.]+|null)\],"maximum_price":\[0,\{"final_price":\[0,\{"currency":\[0,"RON"\],"value":\[0,([\d.]+)\]/g;

/** Numele produsului din JSON-LD (GymBeam îl pune într-un `@graph`, lângă organizație). */
function productName(html: string): string | null {
  for (const block of jsonLdBlocks(html)) {
    const graph = (block as { "@graph"?: unknown })["@graph"];
    for (const node of Array.isArray(graph) ? graph : [block]) {
      const n = node as { "@type"?: unknown; name?: unknown };
      if (n["@type"] === "Product" && typeof n.name === "string") return n.name;
    }
  }
  return null;
}

/**
 * Un produs GymBeam epuizat: JSON-LD-ul nu mai are ofertă, dar prețul și stocul rămân în datele paginii, câte unul pe
 * variantă (gramaj, aromă). Ca la produsele în stoc (`lowPrice`), prețul e „de la”, cel mai mic. Citim pagina doar dacă
 * toate variantele spun `OUT_OF_STOCK`: altfel nu e pagina unui produs epuizat și nu ghicim.
 */
export function gymbeamSoldOut(externalId: string, html: string, url: string): ScrapedProduct {
  const data = html.replace(/&quot;/g, '"');
  const statuses = new Set([...data.matchAll(/"stock_status":\[0,"([A-Z_]+)"\]/g)].map((m) => m[1]));
  const soldOut = statuses.size === 1 && statuses.has("OUT_OF_STOCK");
  const prices = [...data.matchAll(FINAL_PRICE)].map((m) => parseDecimalPrice(m[1])).filter((p): p is number => p != null && p > 0);
  if (!soldOut || !prices.length) throw new ParseError("gymbeam", url, "pagina nu are preț în datele structurate");
  const price = Math.min(...prices);
  const title = cleanTitle(productName(html) ?? "");
  if (!title) throw new ParseError("gymbeam", url, "pagina nu are titlu");
  return {
    store: "gymbeam",
    externalId,
    url,
    title,
    currency: "RON",
    priceBani: price,
    listPriceBani: null,
    inStock: false,
    sku: null,
    variant: null,
    variants: [],
  };
}
