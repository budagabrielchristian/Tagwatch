import type { StoreAdapter } from "../types.ts";
import { parseRoPrice } from "../money.ts";
import { baseProduct, cheapestOffer, finish, onHost, tryUrl } from "./common.ts";

/**
 * epantofi.ro: `/p/<nume>-<cod de bare>`. Prețul și stocul vin din JSON-LD (`ProductGroup`), cu o ofertă pe mărime.
 * Linkul nu alege o mărime, așa că prețul e „de la” și produsul e în stoc dacă măcar o mărime e;
 * mărimile, fiecare cu stocul ei, sunt în `variants`.
 * Prețul tăiat e „Prețul inițial”, scris după „Prețul actual” al produsului; îl luăm doar dacă prețul actual e cel citit.
 * Magazinul nu publică un sitemap, deci nu intră în catalog: produsele lui se adaugă cu linkul.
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
    const product = baseProduct("epantofi", this.productId(url) ?? "", html, url, { pick: cheapestOffer, anyVariant: true });
    // Textul de la prețul produsului până la următorul „Prețul actual” (cel al altui produs din pagină).
    const at = html.indexOf("Prețul actual");
    const text = at < 0 ? "" : html.slice(at, at + 12_000).replace(/<[^>]*>/g, " ").replace(/&nbsp;|\s+/g, " ");
    const own = text.slice(0, text.indexOf("Prețul actual", 1) > 0 ? text.indexOf("Prețul actual", 1) : undefined);
    const now = parseRoPrice(own.match(/^Prețul actual ([\d.,]+)/)?.[1] ?? "");
    const before = parseRoPrice(own.match(/Prețul inițial: *([\d.,]+)/)?.[1] ?? "");
    return finish({ ...product, listPriceBani: now === product.priceBani ? before : null });
  },
};
