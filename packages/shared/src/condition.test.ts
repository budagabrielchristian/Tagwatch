import { describe, expect, it } from "vitest";
import { conditionOf, needsGrade } from "./condition";
import { parseQuery, scoreTitle } from "./search";
import { parseProductUrl } from "./url";

describe("starea produsului", () => {
  it("din nume: resigilat și recondiționat, dar nu „resigilabil”", () => {
    expect(conditionOf("forit", "RESIGILAT Laptop Lenovo V15")).toBe("open_box");
    expect(conditionOf("ozone", "Căști Sony resigilate")).toBe("open_box");
    expect(conditionOf("carrefour", "Pungi resigilabile 20 buc")).toBe("new");
    expect(conditionOf("forit", "Laptop Dell Latitude recondiționat")).toBe("refurbished");
    // Magazinele scriu „NewCondition” la orice: numele bate pagina.
    expect(conditionOf("forit", "Monitor resigilat", "https://schema.org/NewCondition")).toBe("open_box");
  });

  it("titlurile de cărți nu sunt stări", () => {
    expect(conditionOf("okian", "The Refurbished Life")).toBe("new");
    expect(conditionOf("elefant", "Vremuri second-hand")).toBe("new");
  });

  it("din pagină și din magazin", () => {
    expect(conditionOf("f64", "Canon EOS R6", "https://schema.org/UsedCondition")).toBe("used");
    expect(conditionOf("flip", "Samsung Galaxy S25 5G, Navy, 128 GB")).toBe("refurbished");
    expect(conditionOf("forit", "Samsung S25 128GB")).toBe("new");
  });

  it("linkul Flip cu `shape` e un produs separat; fără el, trebuie aleasă o stare", () => {
    const page = "https://flip.ro/magazin/samsung/telefon-mobil-samsung-galaxy-s25-5g-128gb-navy/75269713/";
    const any = parseProductUrl(page)!;
    expect(any).toMatchObject({ externalId: "75269713", canonicalUrl: page });
    expect(needsGrade(any)).toBe(true);
    const one = parseProductUrl(`${page}?shape=Foarte%20bun&utm_source=x`)!;
    expect(one).toMatchObject({ externalId: "75269713:foarte-bun", canonicalUrl: `${page}?shape=Foarte%20bun` });
    expect(needsGrade(one)).toBe(false);
    expect(parseProductUrl(one.canonicalUrl)).toEqual(one);
    // O stare necunoscută nu inventează un produs.
    expect(parseProductUrl(`${page}?shape=altceva`)!.externalId).toBe("75269713");
  });

  it("căutarea: cuvintele despre stare aleg starea, nu numele", () => {
    const q = parseQuery("iphone 15 recondiționat");
    expect(q.condition).toBe("refurbished");
    expect(scoreTitle("Apple iPhone 15, Black, 128 GB", q)).toBeGreaterThan(0);
    expect(parseQuery("iphone sh").condition).toBe("refurbished");
    expect(parseQuery("laptop second hand").condition).toBe("refurbished");
    expect(parseQuery("vremuri second hand").condition).toBeNull();
    expect(parseQuery("laptop resigilat").condition).toBe("open_box");
    expect(parseQuery("iphone 15").condition).toBeNull();
  });
});
