import { describe, expect, it } from "vitest";
import { parseProductUrl, storeFromHost, titleFromUrl } from "./url";

describe("storeFromHost", () => {
  it.each([
    ["https://altex.ro/x", "altex"],
    ["https://www.amazon.de/dp/B000000000", "amazon"],
    ["https://www.amazon.co.uk/x", "amazon"],
    ["forit.ro/ceva", "forit"],
    ["https://www.elefant.ro/x", "elefant"],
    ["https://jysk.ro/x", "jysk"],
  ])("%s → %s", (url, store) => {
    expect(storeFromHost(url)).toBe(store);
  });

  it.each(["", "nu e link", "https://altex.ro.example.com/cpd/X/", "https://notamazon.com/dp/B000000000", "https://www.emag.ro/x/pd/A/"])(
    "nu recunoaște %j",
    (url) => {
      expect(storeFromHost(url)).toBeNull();
    },
  );
});

describe("parseProductUrl", () => {
  it.each([
    ["https://altex.ro/televizor-demo/cpd/uhd55x/?utm_source=x", "altex", "UHD55X", "https://altex.ro/televizor-demo/cpd/UHD55X/"],
    ["https://www.amazon.de/Some-Product/dp/B0ABCDEF12/ref=sr_1_1?keywords=x", "amazon", "B0ABCDEF12", "https://www.amazon.de/dp/B0ABCDEF12"],
    ["https://www.forit.ro/aspirator-test-bp602303?gclid=1", "forit", "602303", "https://www.forit.ro/aspirator-test-bp602303"],
    ["https://carrefour.ro/produse/telefon-test-19-42509322", "carrefour", "42509322", "https://carrefour.ro/produse/telefon-test-19-42509322"],
    [
      "https://www.elefant.ro/joc-test_7ab346e8-f0e0-4432-9a6c-23512697b198",
      "elefant",
      "7ab346e8-f0e0-4432-9a6c-23512697b198",
      "https://www.elefant.ro/joc-test_7ab346e8-f0e0-4432-9a6c-23512697b198",
    ],
    ["https://www.notino.ro/marca/parfum-test/p-16314471/", "notino", "16314471", "https://www.notino.ro/marca/parfum-test/p-16314471/"],
    ["https://www.notino.ro/marca/set-cadou-7173400/", "notino", "7173400", "https://www.notino.ro/marca/set-cadou-7173400/"],
    ["https://www.aboutyou.ro/p/marca/sneaker-test-32191359?vid=92521395&utm_source=x", "aboutyou", "32191359:92521395", "https://www.aboutyou.ro/p/marca/sneaker-test-32191359?vid=92521395"],
    ["https://www.aboutyou.ro/p/marca/sneaker-test-32191359", "aboutyou", "32191359", "https://www.aboutyou.ro/p/marca/sneaker-test-32191359"],
    ["https://epantofi.ro/p/cizme-test-negru-5907964614111", "epantofi", "5907964614111", "https://epantofi.ro/p/cizme-test-negru-5907964614111"],
    ["https://jysk.ro/baie/prosoape/prosop-baie-test-50x100", "jysk", "prosop-baie-test-50x100", "https://jysk.ro/baie/prosoape/prosop-baie-test-50x100"],
    ["https://ozone.ro/product/laptop-test-16gb?utm_source=x", "ozone", "laptop-test-16gb", "https://www.ozone.ro/product/laptop-test-16gb/"],
    ["https://www.f64.ro/obiectiv-test-105mm/p?skuId=1", "f64", "obiectiv-test-105mm", "https://www.f64.ro/obiectiv-test-105mm/p"],
    ["https://www.mobexpert.ro/products/900100?variant=79", "mobexpert", "900100", "https://mobexpert.ro/products/900100"],
  ])("%s", (url, store, externalId, canonicalUrl) => {
    expect(parseProductUrl(url)).toEqual({ store, externalId, canonicalUrl });
  });

  it.each([
    "https://altex.ro/televizoare/cpl/",
    "https://altex.ro/cauta/?q=televizor",
    "https://www.amazon.com/s?k=headphones",
    "https://www.forit.ro/memorii-usb/",
    "https://carrefour.ro/telefoane",
    "https://www.elefant.ro/list/jucarii",
    "https://www.notino.ro/parfumuri/",
    "https://www.aboutyou.ro/c/femei/pantofi-20208",
    "https://epantofi.ro/c/femei",
    "https://jysk.ro/baie/prosoape",
    "https://www.ozone.ro/laptopuri/",
    "https://www.f64.ro/foto",
    "https://mobexpert.ro/collections/canapele",
    "https://www.example.com/pd/ABC/",
  ])("nu e un produs: %s", (url) => {
    expect(parseProductUrl(url)).toBeNull();
  });
});

describe("titleFromUrl", () => {
  it("face un titlu provizoriu din slug, fără cod", () => {
    expect(titleFromUrl("https://altex.ro/casti-wireless-demo-negru/cpd/D1/")).toBe("Casti wireless demo negru");
    expect(titleFromUrl("https://gymbeam.ro/creatina-pure-weider.html")).toBe("Creatina pure weider");
    expect(titleFromUrl("https://www.forit.ro/aspirator-vertical-test-bp602303")).toBe("Aspirator vertical test");
    expect(titleFromUrl("https://www.forit.ro/memorie-usb-adata-c008-16gb-bp2121")).toBe("Memorie usb adata c008 16gb");
  });

  it("întoarce null când nu există slug", () => {
    expect(titleFromUrl("https://www.amazon.de/dp/B0ABCDEF12")).toBeNull();
  });
});
