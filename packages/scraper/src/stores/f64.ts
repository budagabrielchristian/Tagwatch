import { parseDecimalPrice } from "../money.ts";
import type { StoreAdapter } from "../types.ts";
import { baseProduct, onHost, tryUrl } from "./common.ts";

/**
 * f64.ro (VTEX): `/<nume>/p`; ID-ul e numele din link.
 * JSON-LD are oferta într-un `AggregateOffer`, cu stocul în oferta interioară; prețul tăiat stă în datele aplicației
 * (`"ListPrice":2499.99,"Price":2349.99`), lângă prețul de vânzare.
 */
export const f64: StoreAdapter = {
  id: "f64",
  name: "f64",

  productId(url) {
    const u = tryUrl(url);
    if (!u || !onHost(u, "f64.ro")) return null;
    return u.pathname.match(/^\/([a-z0-9-]+)\/p\/?$/i)?.[1]?.toLowerCase() ?? null;
  },

  parse(html, url) {
    const product = baseProduct("f64", this.productId(url) ?? "", html, url, { listPriceBani: listPrice(html) });
    return { ...product, inStock: product.inStock ?? stock(html) };
  },
};

/** Stocul din oferta interioară a JSON-LD (`"availability":"http://schema.org/OutOfStock"`). */
function stock(html: string): boolean | null {
  const a = html.match(/"availability"\s*:\s*"https?:\/\/schema\.org\/(\w+)"/i)?.[1]?.toLowerCase();
  if (!a) return null;
  if (/instock|limitedavailability|onlineonly|preorder|presale/.test(a)) return true;
  if (/outofstock|soldout|discontinued/.test(a)) return false;
  return null;
}

/**
 * `"Price":Y,"ListPrice":X` din oferta vânzătorului (`commertialOffer`), în orice ordine;
 * doar perechea al cărei `Price` e prețul de vânzare din JSON-LD.
 */
function listPrice(html: string): number | null {
  const sale = parseDecimalPrice(html.match(/"offers"\s*:\s*\{[^}]*?"(?:lowPrice|price)"\s*:\s*"?([\d.]+)/)?.[1]);
  if (sale == null) return null;
  for (const m of html.matchAll(/\{[^{}]*?"Price"\s*:\s*[\d.]+[^{}]*\}/g)) {
    const price = parseDecimalPrice(m[0].match(/"Price"\s*:\s*([\d.]+)/)?.[1]);
    const list = parseDecimalPrice(m[0].match(/"ListPrice"\s*:\s*([\d.]+)/)?.[1]);
    if (price === sale && list != null) return list;
  }
  return null;
}
