import { describe, expect, it } from "vitest";
import { adapterFor } from "../src/index.ts";
import { epantofi } from "../src/stores/epantofi.ts";

/** Pagini scrise de mână, cu marcajul fiecărui magazin (nu sunt copiate de pe site-uri). */
const page = (price: number | string, body: string, name = "Produs test", availability = "InStock") => `<html><head>
<script type="application/ld+json">{"@type":"Product","name":"${name}","offers":{"@type":"Offer","price":"${price}","priceCurrency":"RON","availability":"https://schema.org/${availability}"}}</script>
</head><body>${body}</body></html>`;
// epantofi nu mai e în `STORES` (termenii cer acord), dar parserul rămâne și îl testăm direct.
const read = (url: string, html: string) => (epantofi.productId(url) ? epantofi : adapterFor(url)!.adapter).parse(html, url);

const URLS = {
  teilor: "https://www.teilor.ro/product/inel-test-213035-wh",
  daar: "https://daar.ro/product/inel-test-213035-wh",
  bonami: "https://www.bonami.ro/p/fotoliu-test",
  okian: "https://okian.ro/carte-test-9780593428689.html",
  springfarma: "https://www.springfarma.com/crema-test-50-ml.html",
  lensa: "https://lensa.ro/rame-ochelari-vedere-test-1025-c2/",
  technomani: "https://technomani.ro/product/aspirator-test/",
  mac: "https://www.maccosmetics.ro/product/ruj-test",
  obsentum: "https://obsentum.com/ro/product/TEST100/Parfum/",
  animax: "https://animax.ro/products/cusca-test",
  jysk: "https://jysk.ro/baie/prosoape/prosop-test-50x100-bej",
  epantofi: "https://epantofi.ro/p/cizme-test-negru-5907964614111",
  autobon: "https://www.anvelope-autobon.ro/anvelope-test/test-wsc/255-55-r20-5767/",
};

describe("prețul tăiat, pe magazine", () => {
  it.each([
    ["bonami", 1027, `<div class="RightSection_retailPrice__p4_6D"><span>Preț de referință <span class="RightSection_lineThrough__o27Bo">1 429 Lei</span></span></div>`, 142900],
    ["okian", 191.99, `<div class="price_remade"> <div class="pold"><span>239.99 RON</span></div> <div class="pnew">191.99 RON</div></div>`, 23999],
    ["springfarma", 30.59, `<input name="product" value="7"><span id="old-price-9" data-price-amount="99" data-price-type="oldPrice"></span><span id="old-price-7" data-price-amount="43.7" data-price-type="oldPrice"></span>`, 4370],
    ["lensa", 99.99, `<div class="price-box position-relative"><p class="old_price"><del>1.349,00 Lei</del></p><h5 class="price-value"> 99,99 Lei</h5></div>`, 134900],
    ["technomani", 1099.9, `<div class="price-container"><p class="price"><del aria-hidden="true"><span><bdi>1,549.90&nbsp;<span>lei</span></bdi></span></del> <ins><bdi>1099.90</bdi></ins></p></div>`, 154990],
    ["mac", 150, `"product_was_price":["175.00"]`, 17500],
    ["obsentum", 442, `<div data-cart-product="{&quot;price&quot;:&quot;442 lei&quot;,&quot;originalPrice&quot;:&quot;1.500 lei&quot;}"></div>`, 150000],
    ["animax", 53.64, `{"handle":"cusca-test","price":5364,"available":true,"compare_at_price":7249}`, 7249],
    ["jysk", 1300, `<span class="product-price discountprice"><span>1300 Lei</span> /buc</span><span class="price-before beforeprice" aria-description="A fost">1350 Lei /buc</span>`, 135000],
    ["epantofi", 524.9, `<span>Prețul actual 524,90 Lei</span><div>Prețul inițial: <span>699,90 Lei</span></div>`, 69990],
  ] as const)("%s", (store, price, body, list) => {
    expect(read(URLS[store], page(price, body))).toMatchObject({ priceBani: Math.round(price * 100), listPriceBani: list });
    expect(read(URLS[store], page(price, "")).listPriceBani).toBeNull();
  });

  it("Bonami: „Preț standard”, scris fără să fie tăiat, nu e preț tăiat", () => {
    const body = `<div class="RightSection_retailPrice__p4_6D"><span>Preț standard 1 449 Lei</span></div>`;
    expect(read(URLS.bonami, page(1022, body)).listPriceBani).toBeNull();
  });

  it("nu ia reducerea altui produs din pagină", () => {
    const other = `{"handle":"alt-produs","price":5364,"compare_at_price":9900}`;
    expect(read(URLS.animax, page(53.64, `{"handle":"cusca-test","price":5364,"compare_at_price":null}${other}`)).listPriceBani).toBeNull();
    expect(read(URLS.animax, page(53.64, other)).listPriceBani).toBeNull();
    expect(read(URLS.epantofi, page(100, `Prețul actual 100,00 Lei <p>Prețul actual 80,00 Lei Prețul inițial: 120,00 Lei</p>`)).listPriceBani).toBeNull();
    const old = `<div class="price-box position-relative"><h5>50,00 Lei</h5></div><del>600,00 lei</del>`;
    expect(read(URLS.lensa, page(50, old)).listPriceBani).toBeNull();
  });

  it("un „preț vechi” mai mic decât prețul de acum nu e o reducere", () => {
    expect(read(URLS.okian, page(72.99, `<div class="price_remade"><div class="pold"><span>71.99 RON</span></div><div class="pnew">`)).listPriceBani).toBeNull();
  });
});

describe("unde datele structurate greșesc", () => {
  it("Teilor și DAAR: la reduceri, JSON-LD are prețul vechi; bun e cel afișat", () => {
    const shown = `<div class="styles__OriginalPrice-sc-1-5 a">4.990<!-- -->,<span class="d">00</span> <!-- -->RON</div><div class="styles__Price-sc-1-6 b">2.994<!-- -->,<span class="d">00</span> <!-- -->RON</div>`;
    expect(read(URLS.teilor, page(4990, shown))).toMatchObject({ priceBani: 299400, listPriceBani: 499000 });
    expect(read(URLS.teilor, page(4990, shown.slice(shown.indexOf("</div>") + 6)))).toMatchObject({ priceBani: 299400, listPriceBani: null });
    expect(read(URLS.daar, page(4990, `"staticProduct":{"discount":40}`))).toMatchObject({ priceBani: 299400, listPriceBani: 499000 });
    expect(read(URLS.daar, page(4990, `"staticProduct":{"discount":null}`))).toMatchObject({ priceBani: 499000, listPriceBani: null });
  });

  it("stocul mărimilor dintr-un AggregateOffer", () => {
    const sizes = (...stock: string[]) => `<script type="application/ld+json">{"@type":"Product","name":"Inel","offers":{"@type":"AggregateOffer","lowPrice":100,"priceCurrency":"RON","offers":[${stock
      .map((s) => `{"@type":"Offer","price":100,"availability":"https://schema.org/${s}"}`)
      .join()}]}}</script>`;
    expect(read(URLS.daar, sizes("OutOfStock", "InStock")).inStock).toBe(true);
    expect(read(URLS.daar, sizes("OutOfStock", "OutOfStock")).inStock).toBe(false);
  });

  it("Technomani: titlul și stocul din pagină, nu „BackOrder”", () => {
    const html = page(50, `<h1 class="product_title entry-title">Aspirator Test 14&#8243;</h1><p class="stock in-stock">În stoc</p>`, "Aspirator - Technomani.ro", "BackOrder");
    expect(read(URLS.technomani, html)).toMatchObject({ title: "Aspirator Test 14″", inStock: true });
  });

  it("MAC: „BackOrder” înseamnă epuizat când nu se poate pune în coș", () => {
    const html = (v: boolean) => page(50, `<div data-product-is-shoppable-value="${v}">`, "Ruj", "BackOrder");
    expect([read(URLS.mac, html(false)).inStock, read(URLS.mac, html(true)).inStock]).toEqual([false, true]);
  });

  it("Autobon: numele întreg, cu marcă și sezon", () => {
    expect(read(URLS.autobon, page(50, `item_name: 'Anvelope iarna Test Wsc 255/55 R20 ',`, "Wsc 255/55 R20")).title).toBe("Anvelope iarna Test Wsc 255/55 R20");
  });

  it("Mobexpert: o variantă cu prețul 0 nu ascunde varianta care se vinde", () => {
    const offer = (p: string, s: string) => `{"@type":"Offer","price":"${p}","priceCurrency":"RON","availability":"https://schema.org/${s}"}`;
    const html = `<script type="application/ld+json">{"@type":"Product","name":"Dulap","offers":[${offer("0.00", "OutOfStock")},${offer("1718.00", "InStock")}]}</script>`;
    expect(read("https://mobexpert.ro/products/mon02137", html)).toMatchObject({ priceBani: 171800, inStock: true });
  });
});
