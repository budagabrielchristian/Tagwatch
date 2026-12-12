import { jsonLdOffers } from "../jsonld.ts";
import { parseDecimalPrice } from "../money.ts";
import type { ScrapedProduct, StoreAdapter } from "../types.ts";
import { baseProduct, cleanTitle, metaContent, offerForUrl, onHost, tryUrl } from "./common.ts";

/** ozone.ro: `/product/<nume>/`, fără cod numeric în link; ID-ul e numele din link. */
export const ozone: StoreAdapter = {
  id: "ozone",
  name: "Ozone",

  productId(url) {
    const u = tryUrl(url);
    if (!u || !onHost(u, "ozone.ro")) return null;
    return u.pathname.match(/^\/product\/([a-z0-9-]+)\/?$/i)?.[1]?.toLowerCase() ?? null;
  },

  parse(html, url) {
    const gone = soldOut(this.productId(url) ?? "", html, url);
    if (gone) return gone;
    return baseProduct("ozone", this.productId(url) ?? "", html, url, { listPriceBani: listPrice(html, url) });
  },
};

/**
 * La un produs epuizat, Ozone scoate JSON-LD-ul, dar prețul rămâne în `<meta property="product:price:amount">`.
 * Îl luăm de acolo doar când pagina spune singură că produsul e epuizat (`item_stock_status`, primul e al produsului).
 */
function soldOut(externalId: string, html: string, url: string): ScrapedProduct | null {
  if (jsonLdOffers(html).length) return null;
  if (html.match(/"item_stock_status"\s*:\s*"([^"]+)"/)?.[1]?.toLowerCase() !== "out of stock") return null;
  const priceBani = parseDecimalPrice(metaContent(html, "product:price:amount"));
  const title = cleanTitle(metaContent(html, "og:title") ?? "");
  if (!priceBani || !title) return null;
  return {
    store: "ozone",
    externalId,
    url,
    title,
    currency: metaContent(html, "product:price:currency") ?? "RON",
    priceBani,
    listPriceBani: null,
    inStock: false,
    sku: null,
    variant: null,
    variants: [],
  };
}

/**
 * Prețul tăiat e „PRP” (prețul recomandat), afișat lângă preț:
 * `<div class="old-price"> <span id="product-price-513407"> … hyva.formatPrice(4134.99 + …)`.
 * Pagina are și carduri cu alte produse, deci luăm blocul al cărui preț final (`initPrice513407 … initialFinalPrice: 3709.99`)
 * e chiar prețul produsului din JSON-LD.
 */
function listPrice(html: string, url: string): number | null {
  const price = offerForUrl(jsonLdOffers(html), url)?.priceBani;
  if (price == null) return null;
  for (const m of html.matchAll(/initPrice(\d+)\(\)[\s\S]{0,4000}?initialFinalPrice:\s*([\d.]+)/g)) {
    if (parseDecimalPrice(m[2]) !== price) continue;
    const old = html.match(
      new RegExp(`class="old-price[^"]*"[^>]*>\\s*<span[^>]*id="product-price-${m[1]}"[\\s\\S]{0,600}?formatPrice\\(([\\d.]+)`),
    )?.[1];
    return old ? parseDecimalPrice(old) : null;
  }
  return null;
}
