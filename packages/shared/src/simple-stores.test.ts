import { describe, expect, it } from "vitest";
import { LIVE_STORES, StoreCode } from "./schemas";
import { SIMPLE_STORES } from "./simple-stores";
import { parseProductUrl } from "./url";

describe("magazinele simple", () => {
  it.each([
    ["https://www.hornbach.ro/p/indicator-avertizare-interzis-accesul/10318873/?utm_source=x", "hornbach", "10318873", "https://www.hornbach.ro/p/indicator-avertizare-interzis-accesul/10318873/"],
    ["https://bonami.ro/p/set-universal-9-piese-joseph-joseph-nest", "bonami", "set-universal-9-piese-joseph-joseph-nest", "https://www.bonami.ro/p/set-universal-9-piese-joseph-joseph-nest"],
    ["https://okian.ro/nubia-the-reckoning-9780593428689.html", "okian", "9780593428689", "https://okian.ro/nubia-the-reckoning-9780593428689.html"],
    ["https://flip.ro/magazin/apple/telefon-mobil-apple-iphone-x-64gb-space-grey/133/", "flip", "133", "https://flip.ro/magazin/apple/telefon-mobil-apple-iphone-x-64gb-space-grey/133/"],
    ["https://technomani.ro/product/aeroterma-diplomat-p99", "technomani", "aeroterma-diplomat-p99", "https://technomani.ro/product/aeroterma-diplomat-p99/"],
    ["https://www.tefal.ro/mixer-de-mana-prep-mix-ht462138-alb-500-w", "tefal", "mixer-de-mana-prep-mix-ht462138-alb-500-w", "https://www.tefal.ro/mixer-de-mana-prep-mix-ht462138-alb-500-w"],
    ["https://www.springfarma.com/hipp-1-organic-lapte-de-inceput-300-g.html", "springfarma", "hipp-1-organic-lapte-de-inceput-300-g", "https://www.springfarma.com/hipp-1-organic-lapte-de-inceput-300-g.html"],
    ["https://animax.ro/products/nisip-pentru-litiera-intersand-7-kg", "animax", "nisip-pentru-litiera-intersand-7-kg", "https://animax.ro/products/nisip-pentru-litiera-intersand-7-kg"],
    ["https://www.anvelope-autobon.ro/anvelope-cooper/cooper-cobra-g-t/235-60-r15-5767/", "autobon", "235-60-r15-5767", "https://www.anvelope-autobon.ro/anvelope-cooper/cooper-cobra-g-t/235-60-r15-5767/"],
    ["https://hamza.ro/en/products/fusta-neagra-mini-goddess", "hamza", "fusta-neagra-mini-goddess", "https://hamza.ro/products/fusta-neagra-mini-goddess"],
    ["https://www.teilor.ro/product/inel-din-aur-alb-cu-diamante-213035-wh", "teilor", "inel-din-aur-alb-cu-diamante-213035-wh", "https://www.teilor.ro/product/inel-din-aur-alb-cu-diamante-213035-wh"],
    ["https://daar.ro/product/cercei-delfini-din-aur-galben-223263-ye", "daar", "cercei-delfini-din-aur-galben-223263-ye", "https://daar.ro/product/cercei-delfini-din-aur-galben-223263-ye"],
    ["https://lensa.ro/ochelari-de-soare-barbati-hugo-hg-1433-s-6lb/", "lensa", "ochelari-de-soare-barbati-hugo-hg-1433-s-6lb", "https://lensa.ro/ochelari-de-soare-barbati-hugo-hg-1433-s-6lb/"],
    ["https://www.maccosmetics.ro/product/168-synthetic-large-angled-contour-brush", "mac", "168-synthetic-large-angled-contour-brush", "https://www.maccosmetics.ro/product/168-synthetic-large-angled-contour-brush"],
    ["https://obsentum.com/ro/product/OBSENTCRED_RPO/Royal%20Princess%20Oud_Parent/", "obsentum", "obsentcred_rpo", "https://obsentum.com/ro/product/OBSENTCRED_RPO/Royal%20Princess%20Oud_Parent/"],
    ["https://www.lidl.ro/p/focaccia-cu-usturoi/p10064781?utm_source=x", "lidl", "10064781", "https://www.lidl.ro/p/focaccia-cu-usturoi/p10064781"],
    ["https://www.motivi.com/ro_RO/top-cu-franjuri-din-paiete-D183Q000713N033.html", "motivi", "d183q000713n033", "https://www.motivi.com/ro_RO/top-cu-franjuri-din-paiete-D183Q000713N033.html"],
    ["https://www.beautymania.ro/seventeen-ruj-matte-lasting-lipstick-36-5g.html?utm_source=x", "beautymania", "seventeen-ruj-matte-lasting-lipstick-36-5g", "https://beautymania.ro/seventeen-ruj-matte-lasting-lipstick-36-5g.html"],
    ["https://gymbeam.ro/cazeina-micelara-gymbeam.html#154", "gymbeam", "cazeina-micelara-gymbeam", "https://gymbeam.ro/cazeina-micelara-gymbeam.html"],
  ])("%s", (url, store, id, canonical) => {
    expect(parseProductUrl(url)).toEqual({ store, externalId: id, canonicalUrl: canonical });
  });

  it.each([
    "https://www.hornbach.ro/c/baie-sanitare/instalatii-sanitare/S32447/",
    "https://www.bonami.ro/c/marci/slim-max",
    // Libris și iStyle așteaptă acordul: nici produsele lor nu se recunosc încă.
    "https://www.libris.ro/carte/mineiul-pe-septembrie/357763",
    "https://istyle.ro/products/2024-apple-watch-ocean-band-extension-mxtg3zm-a",
    "https://okian.ro/books.html",
    "https://okian.ro/books/the-arts.html",
    "https://flip.ro/telefoane/huawei/",
    "https://technomani.ro/help/terms-and-conditions/",
    "https://www.tefal.ro/mic-dejun",
    "https://www.tefal.ro/produse-reciclabile",
    "https://www.springfarma.com/vitamine-si-suplimente/sanatatea-ochilor/vedere-incetosata.html",
    "https://animax.ro/collections/caini",
    "https://www.anvelope-autobon.ro/anvelope-cooper/",
    "https://www.anvelope-autobon.ro/anvelope-auto/mazda/cx-3/",
    "https://www.anvelope-autobon.ro/anvelope-auto/mazda/bt-50/",
    "https://hamza.ro/collections/rochii",
    "https://www.teilor.ro/bijuterii/inele",
    "https://lensa.ro/ochelari-soare/",
    "https://lensa.ro/ochelari-de-soare-barbati/",
    "https://www.maccosmetics.ro/products/mini-mac-travel-size-makeup",
    "https://obsentum.com/ro/c/homefragrances/",
    "https://obsentum.com/en/product/OBSENTCRED_RPO/Royal/",
    "https://www.lidl.ro/c/alimente-bauturi/s10068374",
    "https://www.motivi.com/ro_RO/trending-now/party-collection",
    "https://www.motivi.com/it_IT/camicia-corta-in-mussola-di-ramie-5021W000522N.html",
    "https://www.motivi.com/ro_RO/termeni-%C8%99i-condi%C8%9Bii",
    "https://beautymania.ro/machiaj.html",
    "https://beautymania.ro/seturi-cadou-de-craciun.html",
    "https://beautymania.ro/parfumerie/parfum.html",
    "https://beautymania.ro/termeni-si-conditii",
    "https://gymbeam.ro/proteine",
    "https://gymbeam.ro/proteine/izolat",
    "https://gymbeam.ro/content/termeni-si-conditii",
  ])("nu ia drept produs %s", (url) => {
    expect(parseProductUrl(url)).toBeNull();
  });

  it("fiecare magazin simplu are cod, se citește acum și are hostul lui", () => {
    for (const s of SIMPLE_STORES) {
      expect(StoreCode.options).toContain(s.code);
      expect(LIVE_STORES).toContain(s.code);
    }
    expect(new Set(SIMPLE_STORES.map((s) => s.host)).size).toBe(SIMPLE_STORES.length);
  });
});
