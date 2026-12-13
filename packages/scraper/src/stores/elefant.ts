import { parseDecimalPrice, parseRoPrice } from "../money.ts";
import { ParseError, type StoreAdapter } from "../types.ts";
import { cleanTitle, finish, onHost, tryUrl } from "./common.ts";

/**
 * elefant.ro: `/<nume>_<uuid>`, ex. `/joc-rummy-remy-medias_7ab346e8-…`. Pagina nu are JSON-LD:
 * citim datele de analytics ale paginii (`GTMproductDetail`) și verificăm cu prețul afișat.
 * La reduceri, prețul tăiat e în blocul `old-price`, lângă prețul de acum.
 */
const UUID = /_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;

export const elefant: StoreAdapter = {
  id: "elefant",
  name: "Elefant",

  productId(url) {
    const u = tryUrl(url);
    if (!u || !onHost(u, "elefant.ro")) return null;
    return u.pathname.match(UUID)?.[1]?.toLowerCase() ?? null;
  },

  parse(html, url) {
    const id = this.productId(url) ?? "";
    const raw = html.match(/GTMproductDetail\.push\(\s*(\{[\s\S]*?\})\s*\)/)?.[1];
    let gtm: { id?: unknown; name?: unknown; price?: unknown } = {};
    try {
      gtm = raw ? JSON.parse(raw) : {};
    } catch {
      throw new ParseError("elefant", url, "datele produsului nu se pot citi");
    }
    if (typeof gtm.id === "string" && gtm.id.toLowerCase() !== id) {
      throw new ParseError("elefant", url, "pagina e a altui produs");
    }

    // Prețul afișat al produsului principal; datele de analytics sunt doar o rezervă.
    const shown = (name: string) => parseRoPrice(html.match(new RegExp(`data-testing-id="${name}"[^>]*>([^<]+)<`))?.[1] ?? "");
    // Produsele altor vânzători au prețul doar în tabelul de oferte, fără marcajul `data-testing-id`.
    const vendor = html.match(/class="current-price"[^>]*>([^<]+)</)?.[1];
    const priceBani = shown("current-price") ?? parseRoPrice(vendor ?? "") ?? parseDecimalPrice(gtm.price);
    const title = typeof gtm.name === "string" ? cleanTitle(gtm.name) : "";
    if (priceBani === null) throw new ParseError("elefant", url, "pagina nu are preț");
    if (!title) throw new ParseError("elefant", url, "pagina nu are titlu");

    // Butonul „Adaugă în coș” al formularului principal apare doar când produsul se poate cumpăra.
    const inStock = /data-testing-id="addToCartButton"/.test(html);

    // Pagina n-are JSON-LD sau og:image. Poza principală e cea mare (`mnresize/1000/-/`): de preferat cea cu ID-ul
    // produsului în nume („<id>_1.jpeg”), altfel prima poză de produs mare („images/…/<nume>_1_fullsize.jpg”).
    const big = [...html.matchAll(/https:\/\/media\.elefant\.ro\/mnresize\/1000\/-\/(?:is\/product-images|images)\/[^"'\s<>]+\.(?:jpe?g|png|webp)/gi)].map(
      (m) => m[0],
    );
    const imageUrl = (id ? big.find((u) => u.toLowerCase().includes(`${id}_1.`)) : undefined) ?? big[0] ?? null;

    return finish({
      store: "elefant",
      externalId: id,
      url,
      title,
      currency: "RON",
      priceBani,
      listPriceBani: shown("old-price"),
      inStock,
      sku: id,
      variant: null,
      variants: [],
      imageUrl,
    });
  },
};
