import type { StoreAdapter } from "../types.ts";
import { baseProduct, onHost, tryUrl } from "./common.ts";

/**
 * epantofi.ro: `/p/<nume>-<cod de bare>`. Prețul și stocul vin din JSON-LD (`ProductGroup`).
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
    return baseProduct("epantofi", this.productId(url) ?? "", html, url);
  },
};
