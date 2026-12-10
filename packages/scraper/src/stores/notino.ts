import { parseDecimalPrice } from "../money.ts";
import type { StoreAdapter } from "../types.ts";
import { baseProduct, offerForUrl, onHost, tryUrl } from "./common.ts";

/**
 * notino.ro: o pagină are mai multe variante (ml, nuanțe) cu prețuri diferite.
 * `/<marca>/<nume>/p-16314471/` alege varianta; fără `p-…`, linkul are codul produsului la final.
 */
export const notino: StoreAdapter = {
  id: "notino",
  name: "Notino",

  productId(url) {
    const u = tryUrl(url);
    if (!u || !onHost(u, "notino.ro")) return null;
    return u.pathname.match(/\/p-(\d+)\/?$/)?.[1] ?? u.pathname.match(/^\/[^/]+\/[a-z0-9-]+-(\d{5,})\/?$/i)?.[1] ?? null;
  },

  parse(html, url) {
    const id = this.productId(url) ?? "";
    // Prețul tăiat al variantei afișate: un preț din `originalPriceLineThroughWrapper` doar când e chiar tăiat.
    const struck = html.match(
      /data-has-line-through="true"[^>]*data-testid="originalPriceLineThroughWrapper"[\s\S]{0,400}?content="(\d+(?:[.,]\d+)?)"/,
    )?.[1];
    // Prețul afișat al variantei alese (`data-testid="pd-price" content="449"`). JSON-LD dă uneori
    // prețul cu cod promoțional, pe care nu-l urmărim: nu e prețul pe care îl plătește oricine.
    const shown = html.match(/data-testid="pd-price"[^>]*content="(\d+(?:[.,]\d+)?)"/)?.[1];
    return baseProduct("notino", id, html, url, {
      priceBani: shown ? parseDecimalPrice(shown.replace(",", ".")) : null,
      pick: (offers) => offers.find((o) => o.url?.includes(`/p-${id}/`)) ?? offerForUrl(offers, url),
      listPriceBani: struck ? parseDecimalPrice(struck.replace(",", ".")) : null,
    });
  },
};
