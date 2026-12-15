import type { SimpleStoreCode } from "../../../shared/src/simple-stores.ts";
import { parseDecimalPrice, parseRoPrice } from "../money.ts";
import type { ScrapedProduct } from "../types.ts";
import { compareAtPrice } from "./shopify.ts";

/** Ce schimbă un magazin față de JSON-LD: prețul tăiat și, unde datele structurate greșesc, prețul, titlul sau stocul. */
type Extra = (html: string, product: ScrapedProduct) => Partial<Pick<ScrapedProduct, "title" | "priceBani" | "listPriceBani" | "inStock" | "stockStated">>;

/** Textul dintre două repere din pagină; gol dacă primul lipsește. */
function between(html: string, start: RegExp, end: string, max = 4000): string {
  const at = html.search(start);
  if (at < 0) return "";
  const part = html.slice(at, at + max);
  const stop = part.indexOf(end);
  return stop < 0 ? part : part.slice(0, stop);
}

const ro = (text: string | undefined): number | null => (text ? parseRoPrice(text) : null);

/**
 * Teilor și DAAR (aceeași platformă): la reduceri, JSON-LD-ul păstrează prețul VECHI. Prețul bun e cel afișat; dacă
 * pagina nu-l are în HTML, îl calculăm din procentul reducerii (`discount`) din datele ei.
 */
const teilor: Extra = (html, product) => {
  const shown = (name: string) => ro(html.match(new RegExp(`class="styles__${name}-sc-[^>]*>([\\s\\S]{0,200}?)</div>`))?.[1]);
  const price = shown("Price");
  if (price) return { priceBani: price, listPriceBani: shown("OriginalPrice") };
  const own = html.slice(Math.max(0, html.indexOf('"staticProduct"')));
  const pct = Number(own.match(/"discount":(null|\d+(?:\.\d+)?)/)?.[1]);
  if (!(pct > 0 && pct < 100)) return {};
  return { priceBani: Math.round((product.priceBani * (100 - pct)) / 100), listPriceBani: product.priceBani };
};

const shopify: Extra = (html, p) => ({ listPriceBani: compareAtPrice(html, p.externalId, p.priceBani) });

/** Pe pagini apar și alte produse, cu reducerile lor: fiecare regulă se leagă de produsul paginii. */
export const SIMPLE_EXTRAS: Partial<Record<SimpleStoreCode, Extra>> = {
  teilor,
  daar: teilor,
  animax: shopify,
  hamza: shopify,

  // „Preț de referință 1 429 Lei” e tăiat în pagină; „Preț standard” e scris simplu, deci nu e o reducere anunțată.
  // `RightSection` e caseta de cumpărare a produsului; celelalte produse au `SmallProductCard`.
  bonami: (html) => ({
    listPriceBani: parseRoPrice(html.match(/class="RightSection_retailPrice__[^"]*"><span>[^<]*<span class="RightSection_lineThrough__[^"]*">([^<]+)</)?.[1] ?? ""),
  }),

  // Prețuri cu punct la zecimale: „239.99 RON”.
  okian: (html) => ({
    listPriceBani: parseDecimalPrice(between(html, /class="price_remade"/, 'class="pnew"').match(/class="pold"[^>]*>(?:<[^>]*>)*\s*([\d.]+)/)?.[1]),
    // Cărțile de import („livrare în 4–6 săptămâni”) au „BackOrder”: stocul rămâne necunoscut, dar pagina îl arată.
    ...(/"availability"\s*:\s*"https?:\/\/schema\.org\/BackOrder"/.test(html) ? { stockStated: true } : {}),
  }),

  // „Pret vechi” e, după cum scrie în pagină, cel mai mic preț din ultimele 30 de zile.
  springfarma: (html) => {
    const id = html.match(/name="product" value="(\d+)"/)?.[1];
    return { listPriceBani: id ? parseDecimalPrice(html.match(new RegExp(`id="old-price-${id}"\\s+data-price-amount="([\\d.]+)"`))?.[1]) : null };
  },

  lensa: (html) => ({ listPriceBani: ro(between(html, /class="price-box position-relative"/, "</h5>").match(/<del>([^<]*)<\/del>/)?.[1]) }),

  technomani: (html, p) => {
    // Prețuri cu punct la zecimale: „1,099.90 lei”.
    const old = between(html, /class="price-container"/, "</p>").match(/<del[\s\S]*?<bdi>([\d.,]+)/)?.[1];
    // „BackOrder” din JSON-LD apare la produse pe care pagina le dă în stoc.
    const stock = html.match(/<p class="stock ([a-z-]+)/)?.[1];
    const heading = html.match(/<h1 class="product_title[^>]*>([^<]+)<\/h1>/)?.[1];
    return {
      listPriceBani: parseDecimalPrice(old?.replace(/,/g, "")),
      ...(stock === "in-stock" || stock === "out-of-stock" ? { inStock: stock === "in-stock" } : {}),
      // Fără titlul din pagină, rămâne numele din JSON-LD, care se termină în „ - Technomani.ro”.
      title: heading ?? p.title.replace(/\s*[-–|]\s*technomani(\.ro)?\s*$/i, ""),
    };
  },

  mac: (html, p) => {
    // O nuanță „BackOrder” nu se poate cumpăra; pagina spune dacă produsul se poate pune în coș.
    const shoppable = html.match(/data-product-is-shoppable-value="(true|false)"/)?.[1];
    return {
      listPriceBani: parseDecimalPrice(html.match(/"product_was_price":\["([\d.]+)"/)?.[1]),
      inStock: p.inStock ?? (shoppable ? shoppable === "true" : null),
    };
  },

  obsentum: (html) => ({ listPriceBani: ro(html.match(/data-cart-product="[^"]*&quot;originalPrice&quot;:&quot;([^&]*)&quot;/)?.[1]) }),

  // JSON-LD dă doar modelul („Weathermaster Wsc 255/55 R20”); numele întreg, cu marcă și sezon, e în datele de analytics.
  autobon: (html) => {
    const name = html.match(/item_name['"]?\s*:\s*'([^']+)'/)?.[1];
    return name ? { title: name } : {};
  },
  // Prețul paginii stă imediat după titlu: „40.90 RON” urmat de prețul tăiat „58.90 RON” (`line-through`). Mai jos, pe
  // pagină, sunt alte produse cu reducerile lor, deci citim doar blocul de după `</h1>` și doar dacă prețul de acolo e
  // chiar al produsului.
  beautymania: (html, p) => {
    const block = between(html, /<\/h1>/, "<h2", 1500);
    const m = block.match(/<span>([\d.]+) RON<\/span><\/span><span class="[^"]*line-through[^"]*"><span>([\d.]+) RON<\/span>/);
    if (!m || parseDecimalPrice(m[1]) !== p.priceBani) return {};
    return { listPriceBani: parseDecimalPrice(m[2]) };
  },

  // Datele paginii au, pe fiecare variantă, `final_price` (prețul de acum) și `regular_price` („prețul inițial”, cum îl
  // definesc termenii lor: fără promoții). Luăm perechile cu prețul de acum al produsului și folosim prețul vechi doar
  // dacă toate spun același lucru, ca un produs recomandat cu alt preț vechi să nu ajungă la noi.
  gymbeam: (html, p) => {
    const data = html.replace(/&quot;/g, '"');
    const re = /"final_price":\[0,\{"currency":\[0,"RON"\],"value":\[0,([\d.]+)\][^}]*\}\],"regular_price":\[0,\{"currency":\[0,"RON"\],"value":\[0,([\d.]+)\]/g;
    const before = new Set<number>();
    for (const m of data.matchAll(re)) {
      const now = parseDecimalPrice(m[1]);
      const old = parseDecimalPrice(m[2]);
      if (now === p.priceBani && old != null && old > now) before.add(old);
    }
    return before.size === 1 ? { listPriceBani: [...before][0]! } : {};
  },
};
