import { describe, expect, it } from "vitest";
import { searchCatalog } from "@/mocks/catalog";
import { applyFilters, type Filters } from "@/routes/Search";

const shoesRow = {
  store: "forit" as const,
  externalId: "",
  url: "https://www.forit.ro/x-bp1",
  title: "Pantofi",
  priceBani: null as number | null,
  currency: "RON" as const,
  imageUrl: null,
  category: "Încălțăminte",
  color: null,
  listPriceBani: null,
};

const base: Filters = {
  q: "",
  categories: [],
  brands: [],
  conditions: [],
  stores: [],
  colors: [],
  sizes: [],
  min: null,
  max: null,
  discounted: false,
  priced: false,
  sort: "relevanta",
};

describe("filtrele paginii de căutare", () => {
  it("marca și „doar cu preț citit”", () => {
    const rows = [
      { ...shoesRow, externalId: "1", brand: "Nike", priceBani: 30000 },
      { ...shoesRow, externalId: "2", brand: "Adidas", priceBani: null, source: "catalog" as const },
    ];
    expect(applyFilters(rows, { ...base, brands: ["Nike"] }).map((r) => r.externalId)).toEqual(["1"]);
    expect(applyFilters(rows, { ...base, priced: true }).map((r) => r.externalId)).toEqual(["1"]);
  });

  it("mărimea din nume: mărimi cu pagina lor sau un interval", () => {
    const v = (label: string) => ({ label, url: `https://www.forit.ro/x-${label}-bp1`, priceBani: null, inStock: null });
    const rows = [
      { ...shoesRow, externalId: "1", variants: [v("42"), v("43")] },
      { ...shoesRow, externalId: "2", sizes: ["36", "37", "38"] },
      { ...shoesRow, externalId: "3" },
    ];
    expect(applyFilters(rows, { ...base, sizes: ["shoes:42"] }).map((r) => r.externalId)).toEqual(["1"]);
    expect(applyFilters(rows, { ...base, sizes: ["shoes:37"] }).map((r) => r.externalId)).toEqual(["2"]);
  });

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
