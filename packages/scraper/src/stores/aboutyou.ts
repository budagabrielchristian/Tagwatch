import { ParseError, type StoreAdapter } from "../types.ts";
import { baseProduct, cheapestOffer, metaContent, onHost, tryUrl } from "./common.ts";

/**
 * aboutyou.ro: `/p/<marca>/<nume>-<cod>`. Pagina e a unei culori; fiecare mărime e o variantă cu ofertă,
 * iar linkul unei mărimi are `?vid=<cod mărime>`.
 * Cu `vid` urmărim mărimea aceea: prețul și stocul ei. Fără `vid`, prețul e „de la” (cea mai ieftină
 * mărime în stoc) și produsul e în stoc dacă măcar o mărime e; aplicația cere mărimea înainte.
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
    const vid = tryUrl(url)?.searchParams.get("vid") ?? null;
    // Prețul original vine în datele paginii, deja în bani: `"tracker":{…"price":24792,…,"fullPrice":44790`.
    // E al variantei afișate, deci îl folosim doar când prețul ei e chiar prețul urmărit.
    const tracker = html.match(/"tracker":\{[^}]*"fullPrice":\d+[^}]*\}/)?.[0] ?? "";
    const shownPrice = Number(tracker.match(/"price":(\d+)/)?.[1] ?? NaN);
    const full = Number(tracker.match(/"fullPrice":(\d+)/)?.[1] ?? NaN);
    const og = metaContent(html, "og:title");

    const product = baseProduct("aboutyou", id, html, url, {
      pick: vid
        ? (offers) => {
            const o = offers.find((x) => x.url && tryUrl(x.url)?.searchParams.get("vid") === vid);
            // O mărime scoasă de pe pagină nu se înlocuiește cu alta: ar fi alt preț și alt stoc.
            if (!o) throw new ParseError("aboutyou", url, `mărimea ${vid} nu mai e pe pagină`);
            return o;
          }
        : cheapestOffer,
      anyVariant: !vid,
      // Numele variantelor conțin mărimea („(roz, 35,5)”); titlul paginii nu.
      title: og ? og.replace(/\s*[|–-]\s*ABOUT YOU.*$/i, "") : null,
    });
    const listPriceBani = Number.isFinite(full) && shownPrice === product.priceBani ? full : null;
    return { ...product, listPriceBani: listPriceBani !== null && listPriceBani > product.priceBani ? listPriceBani : null };
  },
};
