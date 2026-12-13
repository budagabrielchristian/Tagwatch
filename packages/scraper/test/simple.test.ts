import { describe, expect, it } from "vitest";
import { adapterFor, STORES } from "../src/index.ts";
import { SIMPLE_STORES } from "../../shared/src/simple-stores.ts";

/** O pagină scrisă de mână, cu JSON-LD cum îl au magazinele simple (nu e copiată de pe vreun site). */
const page = (offer: string) => `<!doctype html><html><head>
<meta property="og:title" content="Titlu din og">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Lampă de birou test","sku":"T-1",
"offers":${offer}}</script></head><body><h1>Lampă de birou test</h1></body></html>`;

const IN_STOCK = page(`{"@type":"Offer","price":"149.90","priceCurrency":"RON","availability":"https://schema.org/InStock"}`);
const OUT_OF_STOCK = page(`{"@type":"Offer","price":"89.00","priceCurrency":"RON","availability":"https://schema.org/OutOfStock"}`);
const NO_PRICE = page(`{"@type":"Offer","priceCurrency":"RON"}`);

describe("adaptoarele magazinelor simple", () => {
  it("toate sunt în lista scraper-ului", () => {
    for (const s of SIMPLE_STORES) expect(STORES.some((a) => a.id === s.code)).toBe(true);
  });

  it("citesc prețul, titlul și stocul din JSON-LD", () => {
    const url = "https://flip.ro/magazin/test/lampa-de-birou-test/133/";
    const m = adapterFor(url);
    expect(m?.adapter.id).toBe("flip");
    const p = m!.adapter.parse(IN_STOCK, url);
    expect(p).toMatchObject({ store: "flip", externalId: "133", title: "Lampă de birou test", priceBani: 14990, inStock: true, listPriceBani: null });
    expect(m!.adapter.parse(OUT_OF_STOCK, url).inStock).toBe(false);
  });

  it("unde pagina nu spune stocul, nu-l ghicim", () => {
    const url = "https://www.hornbach.ro/p/lampa-de-birou/8286905/";
    const p = adapterFor(url)!.adapter.parse(IN_STOCK, url);
    expect([p.store, p.priceBani, p.inStock]).toEqual(["hornbach", 14990, null]);
  });

  it("fără preț dă eroare de citire, nu un preț greșit", () => {
    const url = "https://www.teilor.ro/product/inel-test-213035-wh";
    expect(() => adapterFor(url)!.adapter.parse(NO_PRICE, url)).toThrow(/preț/);
  });
});
