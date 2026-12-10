import type { StoreAdapter } from "../types.ts";
import { baseProduct, cheapestOffer, metaContent, onHost, tryUrl } from "./common.ts";

/**
 * aboutyou.ro: `/p/<marca>/<nume>-<cod>`. Pagina e a unei culori; fiecare mărime e o variantă cu ofertă.
 * Luăm cea mai ieftină mărime în stoc; produsul e în stoc dacă măcar o mărime e.
 */
export const aboutyou: StoreAdapter = {
  id: "aboutyou",
  name: "About You",

  productId(url) {
    const u = tryUrl(url);
    if (!u || !onHost(u, "aboutyou.ro")) return null;
    return u.pathname.match(/^\/p\/[^/]+\/[a-z0-9-]+-(\d{5,})\/?$/i)?.[1] ?? null;
  },

  parse(html, url) {
    const id = this.productId(url) ?? "";
    // Prețul original vine în datele paginii, deja în bani: `"tracker":{…"price":24792,…,"fullPrice":44790`.
    const full = html.match(/"tracker":\{[^}]*"fullPrice":(\d+)/)?.[1];
    const og = metaContent(html, "og:title");
    return baseProduct("aboutyou", id, html, url, {
      pick: cheapestOffer,
      listPriceBani: full ? Number(full) : null,
      // Numele variantelor conțin mărimea („(roz, 35,5)”); titlul paginii nu.
      title: og ? og.replace(/\s*[|–-]\s*ABOUT YOU.*$/i, "") : null,
    });
  },
};
