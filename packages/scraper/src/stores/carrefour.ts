import { jsonLdOffers } from "../jsonld.ts";
import { parseDecimalPrice } from "../money.ts";
import type { StoreAdapter } from "../types.ts";
import { baseProduct, offerForUrl, onHost, tryUrl } from "./common.ts";

/** carrefour.ro: `/produse/<nume>-<cod>`, ex. `/produse/smartphone-...-19-42509322`. */
export const carrefour: StoreAdapter = {
  id: "carrefour",
  name: "Carrefour",

  productId(url) {
    const u = tryUrl(url);
    if (!u || !onHost(u, "carrefour.ro")) return null;
    return u.pathname.match(/^\/produse\/[a-z0-9-]+-(\d{5,})\/?$/i)?.[1] ?? null;
  },

  parse(html, url) {
    const id = this.productId(url) ?? "";
    return baseProduct("carrefour", id, html, url, { listPriceBani: listPrice(html, url) });
  },
};

/**
 * Prețul tăiat are același număr intern ca prețul produsului:
 * `id="product-price-1302166" data-price-amount="799.99"` și `id="old-price-1302166" data-price-amount="999.99"`.
 * Pagina are și carduri cu alte produse, deci alegem blocul al cărui preț e chiar prețul produsului.
 */
function listPrice(html: string, url: string): number | null {
  const price = offerForUrl(jsonLdOffers(html), url)?.priceBani;
  if (price == null) return null;
  for (const m of html.matchAll(/id="product-price-(\d+)"[^>]*data-price-amount="([\d.]+)"[^>]*data-price-type="finalPrice"/g)) {
    if (parseDecimalPrice(m[2]) !== price) continue;
    const old = html.match(new RegExp(`id="old-price-${m[1]}"[^>]*data-price-amount="([\\d.]+)"`))?.[1];
    return old ? parseDecimalPrice(old) : null;
  }
  return null;
}
