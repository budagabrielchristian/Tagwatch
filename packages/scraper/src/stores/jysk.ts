import type { StoreAdapter } from "../types.ts";
import { parseRoPrice } from "../money.ts";
import { baseProduct, finish, onHost, tryUrl } from "./common.ts";

/**
 * jysk.ro: `/<camera>/<categorie>/<nume-produs>`, fără cod în link; ID-ul e ultima parte a linkului.
 * O pagină e un `ProductGroup` cu o variantă pe mărime; alegem varianta din link.
 * Prețul tăiat e „A fost” (`beforeprice`), lângă prețul redus; îl luăm doar dacă prețul redus e cel citit.
 * Stocul se încarcă separat prin JavaScript, deci `inStock` rămâne null.
 */
export const jysk: StoreAdapter = {
  id: "jysk",
  name: "JYSK",

  productId(url) {
    const u = tryUrl(url);
    if (!u || !onHost(u, "jysk.ro")) return null;
    const parts = u.pathname.split("/").filter(Boolean);
    // Categoriile au 1–4 segmente; produsele au cel puțin 3, iar ultimul are de obicei mai multe cuvinte.
    if (parts.length < 3) return null;
    const last = parts[parts.length - 1]!;
    return /^[a-z0-9]+(-[a-z0-9]+){2,}$/i.test(last) ? last.toLowerCase() : null;
  },

  parse(html, url) {
    // O pagină de categorie trece de `productId`, dar nu are ofertă: `baseProduct` aruncă ParseError.
    const product = baseProduct("jysk", this.productId(url) ?? "", html, url);
    const shown = (name: string) =>
      parseRoPrice((html.match(new RegExp(`class="[^"]*\\b${name}\\b[^"]*"[^>]*>([\\s\\S]{0,200}?)</span>`))?.[1] ?? "").replace(/\/\s*\S+\s*$/, ""));
    return finish({ ...product, listPriceBani: shown("discountprice") === product.priceBani ? shown("beforeprice") : null });
  },
};
