import { describe, expect, it } from "vitest";
import { parseProductUrl, storeFromHost, titleFromUrl } from "./url";

describe("storeFromHost", () => {
  it.each([
    ["https://www.emag.ro/ceva", "emag"],
    ["emag.ro/ceva", "emag"],
    ["https://altex.ro/x", "altex"],
    ["https://www.amazon.de/dp/B000000000", "amazon"],
    ["https://www.amazon.co.uk/x", "amazon"],
  ])("%s → %s", (url, store) => {
    expect(storeFromHost(url)).toBe(store);
  });

  it.each(["", "nu e link", "https://emag.ro.example.com/pd/X/", "https://notamazon.com/dp/B000000000"])(
    "nu recunoaște %j",
    (url) => {
      expect(storeFromHost(url)).toBeNull();
    },
  );
});

describe("parseProductUrl", () => {
  it("About You: fiecare mărime (`vid`) e un produs urmărit separat", () => {
    expect(parseProductUrl("https://www.aboutyou.ro/p/marca/sneaker-test-32191359?vid=92521395&utm_source=x")).toEqual({
      store: "aboutyou",
      externalId: "32191359:92521395",
      canonicalUrl: "https://www.aboutyou.ro/p/marca/sneaker-test-32191359?vid=92521395",
    });
    expect(parseProductUrl("https://www.aboutyou.ro/p/marca/sneaker-test-32191359")).toEqual({
      store: "aboutyou",
      externalId: "32191359",
      canonicalUrl: "https://www.aboutyou.ro/p/marca/sneaker-test-32191359",
    });
    expect(parseProductUrl("https://www.aboutyou.ro/c/femei/pantofi-20208")).toBeNull();
  });

  it("eMAG: codul din /pd/, fără parametri de tracking", () => {
    expect(parseProductUrl("https://www.emag.ro/telefon-demo-128gb/pd/dq1abcbbm/?ref=hp_prod&X-Search-Id=1")).toEqual({
      store: "emag",
      externalId: "DQ1ABCBBM",
      canonicalUrl: "https://www.emag.ro/telefon-demo-128gb/pd/DQ1ABCBBM/",
    });
  });

  it("Altex: doar paginile /cpd/", () => {
    expect(parseProductUrl("https://altex.ro/televizor-demo/cpd/UHD55X/?utm_source=x")).toEqual({
      store: "altex",
      externalId: "UHD55X",
      canonicalUrl: "https://altex.ro/televizor-demo/cpd/UHD55X/",
    });
    expect(parseProductUrl("https://altex.ro/televizoare/cpl/")).toBeNull();
    expect(parseProductUrl("https://altex.ro/cauta/?q=televizor")).toBeNull();
  });

  it("Amazon: ASIN din /dp/ sau /gp/product/, pe domeniul original", () => {
    expect(parseProductUrl("https://www.amazon.de/Some-Product/dp/B0ABCDEF12/ref=sr_1_1?keywords=x")).toEqual({
      store: "amazon",
      externalId: "B0ABCDEF12",
      canonicalUrl: "https://www.amazon.de/dp/B0ABCDEF12",
    });
    expect(parseProductUrl("amazon.com/gp/product/b0abcdef12")?.externalId).toBe("B0ABCDEF12");
    expect(parseProductUrl("https://www.amazon.com/s?k=headphones")).toBeNull();
  });

  it("refuză magazinele necunoscute și linkurile fără produs", () => {
    expect(parseProductUrl("https://www.example.com/pd/ABC/")).toBeNull();
    expect(parseProductUrl("https://www.emag.ro/telefoane/c")).toBeNull();
  });
});

describe("titleFromUrl", () => {
  it("face un titlu provizoriu din slug", () => {
    expect(titleFromUrl("https://www.emag.ro/casti-wireless-demo-negru/pd/D1/")).toBe("Casti wireless demo negru");
  });

  it("întoarce null când nu există slug", () => {
    expect(titleFromUrl("https://www.amazon.de/dp/B0ABCDEF12")).toBeNull();
  });
});
