import type { StoreAdapter } from "../types.ts";
import { baseProduct, cheapestOffer, onHost, tryUrl } from "./common.ts";

/**
 * epantofi.ro: `/p/<nume>-<cod de bare>`. Prețul și stocul vin din JSON-LD (`ProductGroup`), cu o ofertă pe mărime.
 * Linkul nu alege o mărime, așa că prețul e „de la” și produsul e în stoc dacă măcar o mărime e;
 * mărimile, fiecare cu stocul ei, sunt în `variants`.
 * Prețul tăiat stă doar în datele aplicației, minificate; nu-l citim până nu avem o sursă stabilă.
 */
export const epantofi: StoreAdapter = {
  id: "epantofi",
  name: "epantofi",

  productId(url) {
    const u = tryUrl(url);
    if (!u || !onHost(u, "epantofi.ro")) return null;
    return u.pathname.match(/^\/p\/[a-z0-9-]+-(\d{8,14})\/?$/i)?.[1] ?? null;
  },

  parse(html, url) {
    return baseProduct("epantofi", this.productId(url) ?? "", html, url, { pick: cheapestOffer, anyVariant: true });
  },
};
