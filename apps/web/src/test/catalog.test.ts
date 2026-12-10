import { describe, expect, it } from "vitest";
import { parseProductUrl } from "@tagwatch/shared";
import { CATALOG, searchCatalog } from "@/mocks/catalog";

describe("căutarea după nume", () => {
  it("găsește fără diacritice și cere toate cuvintele", () => {
    const r = searchCatalog("casti wireless", []);
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => /căști/i.test(x.title) && /wireless/i.test(x.title))).toBe(true);
  });

  it("filtrează după magazin", () => {
    const r = searchCatalog("televizor forit", []);
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.store === "forit")).toBe(true);
  });

  it("nu caută sub două litere", () => {
    expect(searchCatalog("a", [])).toEqual([]);
  });

  it("fiecare produs din catalog are un link pe care îl recunoaștem", () => {
    for (const c of CATALOG) {
      const parsed = parseProductUrl(c.url);
      expect(parsed?.store).toBe(c.store);
      expect(parsed?.externalId).toBe(c.externalId);
      expect(c.url.toLowerCase()).toContain("demo");
    }
  });
});
