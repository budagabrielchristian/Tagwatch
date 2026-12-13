import { describe, expect, it } from "vitest";
import { adapterFor, ParseError } from "../src/index.ts";
import { aboutyou } from "../src/stores/aboutyou.ts";
import { carrefour } from "../src/stores/carrefour.ts";
import { elefant } from "../src/stores/elefant.ts";
import { epantofi } from "../src/stores/epantofi.ts";
import { f64 } from "../src/stores/f64.ts";
import { jysk } from "../src/stores/jysk.ts";
import { mobexpert } from "../src/stores/mobexpert.ts";
import { notino } from "../src/stores/notino.ts";
import { ozone } from "../src/stores/ozone.ts";
import {
  ABOUTYOU,
  CARREFOUR,
  ELEFANT,
  ELEFANT_UNAVAILABLE,
  ELEFANT_URL,
  EPANTOFI,
  EPANTOFI_SIZES,
  F64,
  F64_OUT_NO_DISCOUNT,
  JYSK,
  JYSK_CATEGORY,
  MOBEXPERT,
  MOBEXPERT_ZERO,
  NOTINO,
  NOTINO_NOT_STRUCK,
  OZONE,
  OZONE_NO_PRP,
} from "./fixtures-more.ts";

describe("recunoașterea linkurilor", () => {
  it.each([
    ["https://carrefour.ro/produse/telefon-test-256-gb-19-42509322", "carrefour", "42509322"],
    ["https://www.notino.ro/marca/parfum-test/p-16314471/", "notino", "16314471"],
    ["https://www.notino.ro/hugo-boss/set-cadou-pentru-femei-7173400/", "notino", "7173400"],
    ["https://jysk.ro/baie/prosoape/prosop-baie-malung-50x100-bej", "jysk", "prosop-baie-malung-50x100-bej"],
    [ELEFANT_URL, "elefant", "7ab346e8-f0e0-4432-9a6c-23512697b198"],
    ["https://www.ozone.ro/product/laptop-hp-250r-g9-16gb/", "ozone", "laptop-hp-250r-g9-16gb"],
    ["https://www.f64.ro/sigma-105mm-f-2-8-macro/p", "f64", "sigma-105mm-f-2-8-macro"],
    ["https://mobexpert.ro/products/900100?variant=7931729248316", "mobexpert", "900100"],
  ])("%s", (url, store, id) => {
    const m = adapterFor(url);
    expect(m?.adapter.id).toBe(store);
    expect(m?.id).toBe(id);
  });

  it.each([
    "https://carrefour.ro/telefoane",
    "https://www.notino.ro/parfumuri/",
    "https://www.aboutyou.ro/c/femei/haine-20204",
    // About You e scos din magazinele citite: nici paginile lui de produs nu mai sunt recunoscute.
    "https://www.aboutyou.ro/p/puma/sneaker-low-suede-bloom-32191359",
    "https://epantofi.ro/c/femei/eticheta_produs:noutati",
    // La fel epantofi: termenii lui cer acord.
    "https://epantofi.ro/p/cizme-de-cauciuc-hunter-negru-5907964614111",
    "https://jysk.ro/baie/prosoape",
    "https://www.elefant.ro/list/jucarii-copii-bebe",
    "https://www.elefant.ro/search?SearchTerm=joc",
    "https://www.ozone.ro/laptopuri-calculatoare-si-monitoare/laptopuri/",
    "https://www.f64.ro/foto/obiective",
    "https://mobexpert.ro/collections/canapele",
  ])("nu ia drept produs %s", (url) => {
    expect(adapterFor(url)).toBeNull();
  });
});

describe("Carrefour", () => {
  it("ia prețul tăiat al produsului principal", () => {
    const p = carrefour.parse(CARREFOUR, "https://carrefour.ro/produse/telefon-test-19-42509322");
    expect(p).toMatchObject({ title: "Telefon test 256 GB", priceBani: 79999, listPriceBani: 99999, inStock: true });
  });
});

describe("Notino", () => {
  it("alege varianta din link și prețul afișat, nu pe cel cu cod promoțional", () => {
    const p = notino.parse(NOTINO, "https://www.notino.ro/marca/parfum-test/p-222/");
    expect(p.priceBani).toBe(44900);
    expect(p.inStock).toBe(false);
    expect(p.listPriceBani).toBe(54900);
    expect(p.variant).toBe("50 ml");
    expect(p.variants.map((v) => [v.label, v.url])).toEqual([
      ["100 ml", "https://www.notino.ro/marca/parfum-test/p-111/"],
      ["50 ml", "https://www.notino.ro/marca/parfum-test/p-222/"],
    ]);
  });

  it("ignoră prețul „original” când nu e tăiat", () => {
    expect(notino.parse(NOTINO_NOT_STRUCK, "https://www.notino.ro/marca/parfum-test/p-111/").listPriceBani).toBeNull();
  });
});

describe("About You", () => {
  const base = "https://www.aboutyou.ro/p/marca/sneaker-test-32191359";

  it("urmărește mărimea din link: prețul și stocul ei", () => {
    const p = aboutyou.parse(ABOUTYOU, `${base}?vid=101`);
    expect(p).toMatchObject({ variant: "37", priceBani: 19990, inStock: false, listPriceBani: null });
    expect(p.variants.map((v) => v.label)).toEqual(["36", "37", "38"]);
    expect(p.variants[1]).toEqual({ label: "37", url: `${base}?vid=101`, priceBani: 19990, inStock: false });
  });

  it("prețul tăiat al paginii se ia doar când e al mărimii urmărite", () => {
    expect(aboutyou.parse(ABOUTYOU, `${base}?vid=102`).listPriceBani).toBe(44790);
  });

  it("o mărime care nu mai e pe pagină dă eroare, nu prețul altei mărimi", () => {
    expect(() => aboutyou.parse(ABOUTYOU, `${base}?vid=999`)).toThrow(/mărimea 999/);
  });

  it("fără mărime în link: cea mai ieftină mărime în stoc, ca preț „de la”", () => {
    const p = aboutyou.parse(ABOUTYOU, "https://www.aboutyou.ro/p/marca/sneaker-test-32191359");
    expect(p).toMatchObject({
      title: "Marca Sneaker 'Test' pe Roz",
      priceBani: 24792,
      listPriceBani: 44790,
      inStock: true,
      variant: null,
    });
  });
});

describe("epantofi", () => {
  it("citește ProductGroup cu ofertă directă", () => {
    const p = epantofi.parse(EPANTOFI, "https://epantofi.ro/p/cizme-test-negru-5907964614111");
    expect(p).toMatchObject({ title: "Cizme test negru", priceBani: 39990, listPriceBani: null, inStock: true });
    expect(p.variants).toEqual([]);
  });

  it("cu mărimi: preț „de la”, în stoc dacă măcar o mărime e, fiecare mărime cu stocul ei", () => {
    const p = epantofi.parse(EPANTOFI_SIZES, "https://epantofi.ro/p/cizme-test-negru-5907964614111");
    expect(p).toMatchObject({ variant: null, inStock: true, priceBani: 39990 });
    expect(p.variants.map((v) => [v.label, v.inStock])).toEqual([["38", false], ["39", true], ["40", false]]);
  });
});

describe("JYSK", () => {
  it("alege varianta din link; stocul rămâne necunoscut", () => {
    const p = jysk.parse(JYSK, "https://jysk.ro/baie/prosoape/prosop-test-50x100-bej");
    expect(p).toMatchObject({ title: "Prosop TEST 50x100 bej", priceBani: 1850, inStock: null, sku: "2", variant: "50x100" });
  });

  it("o pagină de categorie dă ParseError", () => {
    expect(() => jysk.parse(JYSK_CATEGORY, "https://jysk.ro/dormitor/paturi/paturi-continentale")).toThrow(ParseError);
  });
});

describe("Elefant", () => {
  it("citește prețul afișat și stocul fără JSON-LD", () => {
    expect(elefant.parse(ELEFANT, ELEFANT_URL)).toMatchObject({
      title: "Joc test & prieteni",
      priceBani: 16999,
      inStock: true,
      listPriceBani: null,
    });
  });

  it("fără buton de cumpărare nu e în stoc; prețul vine din datele paginii", () => {
    expect(elefant.parse(ELEFANT_UNAVAILABLE, ELEFANT_URL)).toMatchObject({ priceBani: 12050, inStock: false });
    // Alt tipar de nume, fără ID: prima poză mare de produs.
    const other = ELEFANT.replace(/<img [^>]*>\n<img [^>]*>/, '<img src="https://media.elefant.ro/mnresize/1000/-/images/24/1287924/bad-romance_1_fullsize.jpg">');
    expect(elefant.parse(other, ELEFANT_URL).imageUrl).toBe("https://media.elefant.ro/mnresize/1000/-/images/24/1287924/bad-romance_1_fullsize.jpg");
    // Poza principală e cea cu ID-ul produsului în nume, nu prima poză din pagină.
    expect(elefant.parse(ELEFANT, ELEFANT_URL).imageUrl).toBe(
      "https://media.elefant.ro/mnresize/1000/-/is/product-images/cartero/7ab346e8/f0e0/4432/9a6c/23512697b198/7ab346e8-f0e0-4432-9a6c-23512697b198_1.jpeg",
    );
  });

  it("refuză o pagină a altui produs", () => {
    expect(() => elefant.parse(ELEFANT, ELEFANT_URL.replace("7ab346e8", "00000000"))).toThrow(/altui produs/);
  });
});

describe("Ozone", () => {
  const url = "https://www.ozone.ro/product/laptop-test-16gb/";
  it("ia „PRP” al produsului paginii, nu al altui card", () => {
    expect(ozone.parse(OZONE, url)).toMatchObject({ externalId: "laptop-test-16gb", priceBani: 370999, listPriceBani: 413499, inStock: true });
  });
  it("fără PRP nu există preț tăiat", () => {
    expect(ozone.parse(OZONE_NO_PRP, url).listPriceBani).toBeNull();
  });
});

describe("f64", () => {
  const url = "https://www.f64.ro/obiectiv-test-105mm/p";
  it("citește stocul din oferta interioară și prețul tăiat din datele aplicației", () => {
    expect(f64.parse(F64, url)).toMatchObject({ title: "Obiectiv Test 105mm F2.8", priceBani: 234999, listPriceBani: 259999, inStock: true });
  });
  it("fără stoc și fără reducere", () => {
    expect(f64.parse(F64_OUT_NO_DISCOUNT, url)).toMatchObject({ inStock: false, listPriceBani: null });
  });
});

describe("Mobexpert", () => {
  const url = "https://mobexpert.ro/products/900100";
  it("ia compare_at_price al produsului (în bani), nu al altui produs", () => {
    expect(mobexpert.parse(MOBEXPERT, url)).toMatchObject({ priceBani: 249900, listPriceBani: 319900, inStock: true });
  });
  it("un preț 0 dă eroare, nu un produs gratuit", () => {
    expect(() => mobexpert.parse(MOBEXPERT_ZERO, url)).toThrow(ParseError);
  });
});

describe("poza produsului (doar adresa)", () => {
  it("o ia din JSON-LD (text, listă sau ImageObject), altfel din og:image, doar https", async () => {
    const { productImage } = await import("../src/index.ts");
    const ld = (image: unknown) =>
      `<script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "X", image, offers: { price: "1" } })}</script>`;
    const page = "https://www.forit.ro/x-bp1";
    expect(productImage(ld("https://cdn.example.ro/a.jpg"), page)).toBe("https://cdn.example.ro/a.jpg");
    expect(productImage(ld(["//cdn.example.ro/b.jpg", "https://cdn.example.ro/c.jpg"]), page)).toBe("https://cdn.example.ro/b.jpg");
    expect(productImage(ld({ "@type": "ImageObject", contentUrl: "/media/d.jpg" }), page)).toBe("https://www.forit.ro/media/d.jpg");
    expect(productImage(`<meta property="og:image" content="http://cdn.example.ro/e.jpg">`, page)).toBe("https://cdn.example.ro/e.jpg");
    expect(productImage(`<meta property="og:image" content="javascript:alert(1)">`, page)).toBeNull();
    expect(productImage("<html></html>", page)).toBeNull();
  });
});

describe("Ozone: produs epuizat", () => {
  const url = "https://www.ozone.ro/product/boxa-test/";
  const page = (status: string) => `<meta property="og:title" content="Boxă&#x20;Test&#x20;2,&#x20;neagră" />
<meta property="product:price:amount" content="759.05"/><meta property="product:price:currency" content="RON"/>
<script>var dl4Objects = [{"ecommerce":{"items":[{"price":759.05,"item_stock_status":"${status}"}]}}];</script>`;

  it("fără JSON-LD, ia prețul din meta, ca fără stoc", () => {
    expect(ozone.parse(page("Out of stock"), url)).toMatchObject({ externalId: "boxa-test", title: "Boxă Test 2, neagră", priceBani: 75905, inStock: false });
  });

  it("dacă pagina nu spune că e epuizat, rămâne o eroare de citire", () => {
    expect(() => ozone.parse(page("In stock"), url)).toThrow(/preț/);
  });
});
