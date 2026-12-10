import { parseRoPrice } from "../money.ts";
import type { StoreAdapter } from "../types.ts";
import { baseProduct } from "./common.ts";

/** itgalaxy.ro: produsele se termină în `-<cod>/`, ex. `/laptopuri/hp/probook-...-1017270/`. */
export const itgalaxy: StoreAdapter = {
  id: "itgalaxy",
  name: "itGalaxy",

  productId(url) {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return null;
    }
    if (u.hostname !== "itgalaxy.ro" && u.hostname !== "www.itgalaxy.ro") return null;
    // Categorie / marcă / produs: trei segmente, ultimul se termină în cod.
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts.length < 3) return null;
    return parts[parts.length - 1]!.match(/-(\d{3,})$/)?.[1] ?? null;
  },

  parse(html, url) {
    const id = this.productId(url) ?? "";
    // Prețul tăiat al produsului principal stă în formularul de cumpărare al acestuia, nu în recomandări:
    // `<form id="add_main_product_<cod>"> … <p class="old_price"><del>1.195,99 lei</del>`.
    const form = html.match(new RegExp(`id="add_main_product_${id}"[\\s\\S]{0,2000}?class="price-value"`))?.[0] ?? "";
    const del = form.match(/class="old_price[^"]*"[^>]*>\s*<del>([^<]+)<\/del>/)?.[1];
    return baseProduct("itgalaxy", id, html, url, { listPriceBani: del ? parseRoPrice(del) : null });
  },
};
