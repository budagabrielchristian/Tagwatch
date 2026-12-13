import { describe, expect, it } from "vitest";
import { adapterFor } from "../src/index.ts";

const URL_ = "https://flip.ro/magazin/test/telefon-test-x1-128gb-negru/123/";
type Shape = [code: string, price: number, inStock: boolean];

/** O pagină scrisă de mână, cu datele în forma folosită de Flip: JSON-LD cu starea deschisă și toate stările în `__NEXT_DATA__`. */
const page = (opened: string, price: number, shapes: Shape[], stock = "InStock") => `<html><head>
<script type="application/ld+json">{"@type":"Product","name":"Telefon Test X1, Negru, 128 GB, ${opened}",
"offers":{"@type":"Offer","price":${price},"priceCurrency":"RON","itemCondition":"https://schema.org/UsedCondition","availability":"https://schema.org/${stock}"}}</script>
</head><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
  props: { pageProps: { options: [{ name: "storage", items: [] }, { name: "shape", items: shapes.map(([value, p, inStock]) => ({ value, inStock, product: { price: p } })) }] } },
})}</script></body></html>`;

const ALL: Shape[] = [["BUN", 2449.99, false], ["FOARTE_BUN", 2549.99, true], ["EXCELENT", 2649.99, true], ["CA_NOU", 2699.99, true]];
const read = (html: string, url: string) => adapterFor(url)!.adapter.parse(html, url);

describe("Flip: stările unui dispozitiv", () => {
  it("fără stare aleasă: prețul celei mai ieftine în stoc și toate stările, fiecare cu linkul ei", () => {
    const p = read(page("Ca nou", 2699.99, ALL), URL_);
    expect(p).toMatchObject({ externalId: "123", title: "Telefon Test X1, Negru, 128 GB", priceBani: 254999, inStock: true, variant: null });
    expect(p.variants.map((v) => [v.label, v.priceBani, v.inStock])).toEqual([
      ["Bun", 244999, false],
      ["Foarte bun", 254999, true],
      ["Excelent", 264999, true],
      ["Ca nou", 269999, true],
    ]);
    expect(p.variants[1]!.url).toBe(`${URL_}?shape=Foarte%20bun`);
  });

  it("cu stare aleasă: prețul ei, orice altă stare ar deschide pagina", () => {
    const p = read(page("Ca nou", 2699.99, ALL), `${URL_}?shape=Excelent`);
    expect(p).toMatchObject({ externalId: "123:excelent", variant: "Excelent", priceBani: 264999, inStock: true });
    expect(read(page("Ca nou", 2699.99, ALL), `${URL_}?shape=Bun`)).toMatchObject({ priceBani: 244999, inStock: false });
  });

  it("prețul tăiat e al stării citite", () => {
    const html = page("Ca nou", 2699.99, ALL).replace('"price":2649.99', '"price":2649.99,"previousPrice":2749.99,"retailPrice":4000');
    expect(read(html, `${URL_}?shape=Excelent`)).toMatchObject({ priceBani: 264999, listPriceBani: 274999 });
    expect(read(html, URL_)).toMatchObject({ priceBani: 254999, listPriceBani: null });
  });

  it("o stare care nu mai apare e fără stoc, nu ia prețul alteia", () => {
    expect(read(page("Ca nou", 2699.99, [["CA_NOU", 2699.99, true]]), `${URL_}?shape=Bun`)).toMatchObject({ variant: "Bun", inStock: false });
  });
});
