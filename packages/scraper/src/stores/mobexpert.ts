import type { StoreAdapter } from "../types.ts";
import { baseProduct, cheapestOffer, offerForUrl, onHost, tryUrl } from "./common.ts";

/**
 * mobexpert.ro (Shopify): `/products/<cod>`; ID-ul e codul din link.
 * Prețul tăiat e `compare_at_price` din datele produsului (deja în bani: 304500 = 3.045,00 lei),
 * luat doar din obiectul al cărui `price` e prețul din JSON-LD. Variantele cu prețul 0
 * nu se vând: dacă prima e așa, luăm cea mai ieftină cu preț.
 */
export const mobexpert: StoreAdapter = {
  id: "mobexpert",
  name: "Mobexpert",

  productId(url) {
    const u = tryUrl(url);
    if (!u || !onHost(u, "mobexpert.ro")) return null;
    return u.pathname.match(/^\/products\/([a-z0-9-]+)\/?$/i)?.[1]?.toLowerCase() ?? null;
  },

  parse(html, url) {
    const product = baseProduct("mobexpert", this.productId(url) ?? "", html, url, {
      pick: (offers) => {
        const first = offerForUrl(offers, url);
        return first?.priceBani ? first : cheapestOffer(offers);
      },
    });
    const m = [...html.matchAll(/"price"\s*:\s*(\d+)\s*,[^{}]{0,400}?"compare_at_price"\s*:\s*(\d+)/g)].find(
      (x) => Number(x[1]) === product.priceBani,
    );
    const compare = m ? Number(m[2]) : null;
    return { ...product, listPriceBani: compare !== null && compare > product.priceBani ? compare : null };
  },
};
