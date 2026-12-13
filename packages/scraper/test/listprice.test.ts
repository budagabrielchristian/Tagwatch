import { describe, expect, it } from "vitest";
import { adapterFor } from "../src/index.ts";
import { listPriceFrom } from "../src/listprice.ts";

// Fragmente scrise de mână după forma paginilor fiecărei platforme (nu sunt copiate de pe vreun site).
// Fiecare are și un produs recomandat, cu prețurile lui, ca să verificăm că nu-i luăm prețul tăiat.

describe("prețul tăiat, după platformă", () => {
  it("Shopify: compare_at_price din obiectul cu prețul de acum", () => {
    const html = `<script>var p = {"id":1,"price":1799,"price_min":1799,"available":true,"compare_at_price":2349,"variants":[]};
      var rec = {"id":2,"price":5000,"compare_at_price":9000};</script>`;
    expect(listPriceFrom("shopify", html, 1799)).toBe(2349);
    expect(listPriceFrom("shopify", `{"price":1799,"compare_at_price":null}`, 1799)).toBeNull();
    // Doar produsul recomandat are preț tăiat: nu e al nostru.
    expect(listPriceFrom("shopify", `{"price":5000,"compare_at_price":9000}`, 1799)).toBeNull();
  });

  it("Magento: old-price-<id> din aceeași cutie cu prețul final", () => {
    const box = (id: number, now: string, before?: string) =>
      `<div class="price-box" data-product-id="${id}"><span id="product-price-${id}" data-price-amount="${now}" data-price-type="finalPrice" class="price-wrapper">` +
      (before ? `</span><span id="old-price-${id}" data-price-amount="${before}" data-price-type="oldPrice" class="price-wrapper"></span></div>` : `</span></div>`);
    const html = box(7, "59.52", "74.4") + box(8, "10.4", "19.9");
    expect(listPriceFrom("magento", html, 5952)).toBe(7440);
    expect(listPriceFrom("magento", box(7, "59.52") + box(8, "10.4", "19.9"), 5952)).toBeNull();
  });

  it("WooCommerce: variantele (display_regular_price) și produsele fără variante (<del>/<ins>)", () => {
    const variants = `<form data-product_variations="[{&quot;display_price&quot;:308.9,&quot;display_regular_price&quot;:691.9},{&quot;display_price&quot;:379.9,&quot;display_regular_price&quot;:740.9}]">`;
    expect(listPriceFrom("woocommerce", variants, 37990)).toBe(74090);
    const simple = `<p class="price"><del aria-hidden="true"><span><bdi>1.299,90&nbsp;<span>lei</span></bdi></span></del> <ins><span><bdi>999,90&nbsp;<span>lei</span></bdi></span></ins></p>`;
    expect(listPriceFrom("woocommerce", simple, 99990)).toBe(129990);
  });

  it("Lidl: prețul tăiat din stroke-price, lângă prețul de acum", () => {
    const html = `<div class="ods-price__stroke-price" aria-hidden="false"><s>14,99 Lei</s></div><div class="ods-price__main-wrapper">
      <div class="ods-price__box"><span>-26%</span></div><div class="ods-price__value">10,99Lei</div></div>`;
    expect(listPriceFrom("lidl", html, 1099)).toBe(1499);
    expect(listPriceFrom("lidl", `<div class="ods-price__value">10,99Lei</div>`, 1099)).toBeNull();
  });

  it("Lensa: <del> din old_price, urmat de price-value", () => {
    const html = `<div class="price-box position-relative"> <p class="old_price mb-0 small"> <del>69,00 Lei</del> </p> <h5 class="price-value mb-1"> 48,30 Lei <small></small></h5></div>`;
    expect(listPriceFrom("lensa", html, 4830)).toBe(6900);
  });

  it("Sylius: originalPrice din datele butonului, doar când e mai mare", () => {
    const html = (now: string, before: string) =>
      `<form data-js-add-to-cart="{&quot;price&quot;:&quot;${now}&quot;,&quot;originalPrice&quot;:&quot;${before}&quot;}">`;
    expect(listPriceFrom("sylius", html("2435 lei", "2865 lei"), 243500)).toBe(286500);
    expect(listPriceFrom("sylius", html("2865 lei", "2865 lei"), 286500)).toBeNull();
  });
});

describe("prețul tăiat la magazinele simple", () => {
  const page = (price: string, extra: string) => `<html><head><script type="application/ld+json">{"@type":"Product","name":"Produs test",
    "offers":{"@type":"Offer","price":"${price}","priceCurrency":"RON","availability":"https://schema.org/InStock"}}</script></head><body>${extra}</body></html>`;

  it("Lidl: adaptorul pune prețul tăiat lângă prețul din JSON-LD", () => {
    const url = "https://www.lidl.ro/p/produs-test/p10000001";
    const html = page("10.99", `<div class="ods-price__stroke-price"><s>14,99 Lei</s></div><div class="ods-price__value">10,99 Lei</div>`);
    expect(adapterFor(url)!.adapter.parse(html, url)).toMatchObject({ priceBani: 1099, listPriceBani: 1499, inStock: null });
  });

  it("un magazin fără sursă de preț tăiat nu citește unul", () => {
    const url = "https://www.teilor.ro/product/inel-test-213035-wh";
    const html = page("100.00", `<div class="ods-price__stroke-price"><s>150,00 Lei</s></div><div class="ods-price__value">100,00 Lei</div>`);
    expect(adapterFor(url)!.adapter.parse(html, url).listPriceBani).toBeNull();
  });
});
