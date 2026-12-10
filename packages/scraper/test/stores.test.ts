import { describe, expect, it } from "vitest";
import { adapterFor, ParseError } from "../src/index.ts";
import { aboutyou } from "../src/stores/aboutyou.ts";
import { carrefour } from "../src/stores/carrefour.ts";
import { elefant } from "../src/stores/elefant.ts";
import { epantofi } from "../src/stores/epantofi.ts";
import { jysk } from "../src/stores/jysk.ts";
import { notino } from "../src/stores/notino.ts";
import {
  ABOUTYOU,
  CARREFOUR,
  ELEFANT,
  ELEFANT_UNAVAILABLE,
  ELEFANT_URL,
  EPANTOFI,
  JYSK,
  JYSK_CATEGORY,
  NOTINO,
  NOTINO_NOT_STRUCK,
} from "./fixtures-more.ts";

describe("recunoașterea linkurilor", () => {
  it.each([
    ["https://carrefour.ro/produse/telefon-test-256-gb-19-42509322", "carrefour", "42509322"],
    ["https://www.notino.ro/marca/parfum-test/p-16314471/", "notino", "16314471"],
    ["https://www.notino.ro/hugo-boss/set-cadou-pentru-femei-7173400/", "notino", "7173400"],
    ["https://www.aboutyou.ro/p/puma/sneaker-low-suede-bloom-32191359", "aboutyou", "32191359"],
    ["https://epantofi.ro/p/cizme-de-cauciuc-hunter-negru-5907964614111", "epantofi", "5907964614111"],
    ["https://jysk.ro/baie/prosoape/prosop-baie-malung-50x100-bej", "jysk", "prosop-baie-malung-50x100-bej"],
    [ELEFANT_URL, "elefant", "7ab346e8-f0e0-4432-9a6c-23512697b198"],
  ])("%s", (url, store, id) => {
    const m = adapterFor(url);
    expect(m?.adapter.id).toBe(store);
    expect(m?.id).toBe(id);
  });

  it.each([
    "https://carrefour.ro/telefoane",
    "https://www.notino.ro/parfumuri/",
    "https://www.aboutyou.ro/c/femei/haine-20204",
    "https://epantofi.ro/c/femei/eticheta_produs:noutati",
    "https://jysk.ro/baie/prosoape",
    "https://www.elefant.ro/list/jucarii-copii-bebe",
    "https://www.elefant.ro/search?SearchTerm=joc",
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
  });

  it("ignoră prețul „original” când nu e tăiat", () => {
    expect(notino.parse(NOTINO_NOT_STRUCK, "https://www.notino.ro/marca/parfum-test/p-111/").listPriceBani).toBeNull();
  });
});

describe("About You", () => {
  it("ia cea mai ieftină mărime în stoc și titlul fără mărime", () => {
    const p = aboutyou.parse(ABOUTYOU, "https://www.aboutyou.ro/p/marca/sneaker-test-32191359");
    expect(p).toMatchObject({
      title: "Marca Sneaker 'Test' pe Roz",
      priceBani: 24792,
      listPriceBani: 44790,
      inStock: true,
    });
  });
});

describe("epantofi", () => {
  it("citește ProductGroup cu ofertă directă", () => {
    const p = epantofi.parse(EPANTOFI, "https://epantofi.ro/p/cizme-test-negru-5907964614111");
    expect(p).toMatchObject({ title: "Cizme test negru", priceBani: 39990, listPriceBani: null, inStock: true });
  });
});

describe("JYSK", () => {
  it("alege varianta din link; stocul rămâne necunoscut", () => {
    const p = jysk.parse(JYSK, "https://jysk.ro/baie/prosoape/prosop-test-50x100-bej");
    expect(p).toMatchObject({ title: "Prosop TEST 50x100 bej", priceBani: 1850, inStock: null, sku: "2" });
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
  });

  it("refuză o pagină a altui produs", () => {
    expect(() => elefant.parse(ELEFANT, ELEFANT_URL.replace("7ab346e8", "00000000"))).toThrow(/altui produs/);
  });
});
