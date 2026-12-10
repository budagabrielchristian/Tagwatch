import { describe, expect, it } from "vitest";
import { searchCatalog } from "@/mocks/catalog";
import { applyFilters, type Filters } from "@/routes/Search";

const base: Filters = { q: "", categories: [], stores: [], colors: [], sizes: [], min: null, max: null, discounted: false, sort: "relevanta" };

describe("filtrele paginii de căutare", () => {
  const shoes = searchCatalog("sneakers", [], null);

  it("mărimea păstrează doar produsele care o au și nu e epuizată", () => {
    const out = applyFilters(searchCatalog("incaltaminte", [], null), { ...base, sizes: ["shoes:37"] });
    // 37 e epuizată în catalogul demo.
    expect(out).toEqual([]);
    expect(applyFilters(shoes, { ...base, sizes: ["shoes:38"] }).length).toBe(shoes.length);
  });

  it("o mărime scrisă în căutare găsește produsul", () => {
    expect(searchCatalog("sneakers 38", [], null).length).toBe(shoes.length);
  });

  it("prețul și ordonarea", () => {
    const all = searchCatalog("casti", [], null);
    const cheap = applyFilters(all, { ...base, max: 100, sort: "pret-crescator" });
    expect(cheap.every((r) => r.currency === "RON" && r.priceBani! <= 10000)).toBe(true);
    const sorted = applyFilters(all, { ...base, sort: "pret-descrescator" }).map((r) => r.priceBani! * (r.currency === "EUR" ? 5 : 1));
    expect(sorted).toEqual([...sorted].sort((a, b) => b - a));
  });

  it("doar reduse", () => {
    const out = applyFilters(searchCatalog("blugi", [], null), { ...base, discounted: true });
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((r) => r.listPriceBani! > r.priceBani!)).toBe(true);
  });
});
