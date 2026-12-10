import { parseRoPrice } from "../money.ts";
import type { StoreAdapter } from "../types.ts";
import { baseProduct } from "./common.ts";

/** forit.ro: produsele se termină în `-bp<cod>`, ex. `/memorie-usb-...-bp2121`. */
export const forit: StoreAdapter = {
  id: "forit",
  name: "Forit",

  productId(url) {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return null;
    }
    if (u.hostname !== "forit.ro" && u.hostname !== "www.forit.ro") return null;
    return u.pathname.match(/-bp(\d+)\/?$/)?.[1] ?? null;
  },

  parse(html, url) {
    const id = this.productId(url) ?? "";
    // Prețul tăiat al produsului principal: `<div class="pd-price-block"> … <span class="was">1.260,80 lei</span>`.
    const block = html.match(/class="pd-price-block"[\s\S]{0,1500}?class="pd-price-now"/)?.[0] ?? "";
    const was = block.match(/class="was"[^>]*>([^<]+)</)?.[1];
    return baseProduct("forit", id, html, url, { listPriceBani: was ? parseRoPrice(was) : null });
  },
};
