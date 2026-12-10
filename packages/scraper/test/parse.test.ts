import { describe, expect, it } from "vitest";
import { adapterFor, parseDecimalPrice, parseRoPrice, parseSitemap, ParseError, productFromJsonLd } from "../src/index.ts";
import { forit } from "../src/stores/forit.ts";
import { itgalaxy } from "../src/stores/itgalaxy.ts";
import { FORIT_DISCOUNTED, FORIT_PLAIN, ITGALAXY_DISCOUNTED, ITGALAXY_PLAIN, NO_PRICE } from "./fixtures.ts";

describe("prețuri", () => {
  it("citește formatul românesc", () => {
    expect(parseRoPrice("1.260,80 lei")).toBe(126080);
    expect(parseRoPrice(" 27,61 ")).toBe(2761);
    expect(parseRoPrice("969<sup>,99</sup> lei")).toBe(96999);
    expect(parseRoPrice("1.039 lei")).toBe(103900);
    expect(parseRoPrice("12,5")).toBe(1250);
    expect(parseRoPrice("preț la cerere")).toBeNull();
  });

  it("citește prețuri zecimale din date structurate", () => {
    expect(parseDecimalPrice("1039.00")).toBe(103900);
    expect(parseDecimalPrice(969.99)).toBe(96999);
    expect(parseDecimalPrice(0.1 + 0.2)).toBe(30);
    expect(parseDecimalPrice("")).toBeNull();
    expect(parseDecimalPrice(-1)).toBeNull();
  });
});

describe("JSON-LD", () => {
  it("găsește produsul și în @graph și oferte în listă", () => {
    expect(productFromJsonLd(ITGALAXY_PLAIN)).toEqual({
      name: "Laptop test 16 inch",
      sku: null,
      priceBani: 498799,
      currency: "RON",
      inStock: true,
    });
  });

  it("tolerează tab-uri brute în stringuri", () => {
    expect(productFromJsonLd(ITGALAXY_DISCOUNTED)?.priceBani).toBe(96999);
  });

  it("întoarce null fără produs", () => {
    expect(productFromJsonLd(NO_PRICE)).toBeNull();
  });
});

describe("Forit", () => {
  const url = "https://www.forit.ro/aspirator-test-3200pa-bp602303";

  it("recunoaște linkurile de produs", () => {
    expect(forit.productId(url)).toBe("602303");
    expect(forit.productId("https://www.forit.ro/memorii-usb/")).toBeNull();
    expect(forit.productId("https://www.altex.ro/x-bp1")).toBeNull();
  });

  it("citește prețul tăiat al produsului principal, nu al cardurilor", () => {
    expect(forit.parse(FORIT_DISCOUNTED, url)).toEqual({
      store: "forit",
      externalId: "602303",
      url,
      title: "Aspirator test 3200Pa",
      currency: "RON",
      priceBani: 103900,
      listPriceBani: 126080,
      inStock: true,
      sku: "ASP-1",
      variant: null,
      variants: [],
    });
  });

  it("fără reducere și fără stoc", () => {
    const p = forit.parse(FORIT_PLAIN, "https://www.forit.ro/stick-usb-bp2121");
    expect(p.title).toBe("Stick USB 16GB & capac");
    expect(p.listPriceBani).toBeNull();
    expect(p.inStock).toBe(false);
  });

  it("aruncă ParseError fără preț", () => {
    expect(() => forit.parse(NO_PRICE, url)).toThrow(ParseError);
  });
});

describe("itGalaxy", () => {
  const url = "https://www.itgalaxy.ro/litiere/ihunt/litiera-test-v5-869434/";

  it("recunoaște linkurile de produs", () => {
    expect(itgalaxy.productId(url)).toBe("869434");
    expect(itgalaxy.productId("https://www.itgalaxy.ro/laptopuri/")).toBeNull();
    expect(itgalaxy.productId("https://www.itgalaxy.ro/laptopuri/hp/")).toBeNull();
  });

  it("ia prețul tăiat din formularul produsului principal", () => {
    const p = itgalaxy.parse(ITGALAXY_DISCOUNTED, url);
    expect(p.priceBani).toBe(96999);
    expect(p.listPriceBani).toBe(119599);
    expect(p.title).toBe("Litiera test V5");
  });

  it("ignoră prețurile tăiate din recomandări", () => {
    const p = itgalaxy.parse(ITGALAXY_PLAIN, "https://www.itgalaxy.ro/laptopuri/hp/laptop-test-1017270/");
    expect(p.listPriceBani).toBeNull();
  });
});

describe("adapterFor și sitemap", () => {
  it("alege magazinul după link", () => {
    expect(adapterFor("https://www.itgalaxy.ro/a/b/c-123456/")?.adapter.id).toBe("itgalaxy");
    expect(adapterFor("https://www.forit.ro/x-bp9")?.id).toBe("9");
    expect(adapterFor("https://www.emag.ro/x/pd/ABC/")).toBeNull();
  });

  it("deosebește index de listă de pagini", () => {
    expect(parseSitemap(`<sitemapindex><sitemap><loc>https://s/a.xml</loc></sitemap></sitemapindex>`)).toEqual({
      sitemaps: ["https://s/a.xml"],
      urls: [],
    });
    expect(parseSitemap(`<urlset><url><loc> https://s/p?a=1&amp;b=2 </loc></url></urlset>`).urls).toEqual([
      "https://s/p?a=1&b=2",
    ]);
  });

  it("citește și sitemap-uri text, fără ultima linie tăiată la citirea parțială", () => {
    expect(parseSitemap("https://s/p/a-1\nhttps://s/p/b-2\n").urls).toEqual(["https://s/p/a-1", "https://s/p/b-2"]);
    expect(parseSitemap("https://s/p/a-1\nhttps://s/p/b-").urls).toEqual(["https://s/p/a-1"]);
  });
});
