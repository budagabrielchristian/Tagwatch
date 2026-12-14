import { describe, expect, it } from "vitest";
import { brandOf, kindOf, modelKey, modelParts, parseQuery, sameModelScore, scoreTitle, stem } from "./search";

const rank = (q: string, titles: string[]) => {
  const pq = parseQuery(q);
  return titles
    .map((t) => [t, scoreTitle(t, pq)] as const)
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([t]) => t);
};

describe("căutarea", () => {
  it("rădăcini: pluralul găsește singularul", () => {
    expect(stem("telefoane")).toBe("telef");
    expect(stem("laptopuri")).toBe("laptop");
    expect(stem("canapele")).toBe("canap");
    expect(stem("nike")).toBe("nike");
    expect(stem("s25")).toBe("s25");
  });

  it("tipul din nume", () => {
    expect(kindOf("Samsung s25 ultra 5g 69 12 256 ds sv")).toBe("Telefoane");
    expect(kindOf("Apple iPhone 16 Pro 128GB Black")).toBe("Telefoane");
    expect(kindOf("Clear case samsung s25 sm 931u")).toBe("Accesorii");
    expect(kindOf("Husă Guess metal logo Galaxy S25 negru")).toBe("Accesorii");
    expect(kindOf("Pantofi sport femei Nike model Daybreak")).toBe("Încălțăminte");
    expect(kindOf("Mobilă de grădină Oslo")).toBe("Mobilă");
    expect(kindOf("Profil de trecere 900x40 mm nikel")).toBeNull();
  });

  it("marca", () => {
    expect(brandOf("Pantofi sport femei nike model daybreak")).toBe("Nike");
    expect(brandOf("Laptop HP 15s")).toBe("HP");
    expect(brandOf("Canapea extensibilă Oslo")).toBeNull();
  });

  it("„nike shoes”: încălțăminte Nike, nu nichel sau mingi", () => {
    expect(
      rank("nike shoes", [
        "Profil de trecere SKANDOR 900x40 mm nikel",
        "Minge de fotbal nike mercurial",
        "Pantofi sport femei nike model daybreak",
        "Adidasi nike w airmax2090",
      ]),
    ).toEqual([
      "Adidasi nike w airmax2090",
      "Pantofi sport femei nike model daybreak",
      "Minge de fotbal nike mercurial",
      "Profil de trecere SKANDOR 900x40 mm nikel",
    ]);
  });

  it("„samsung s25”: telefonul înaintea huselor", () => {
    expect(
      rank("samsung s25", ["Clear case samsung s25 sm 931u", "Samsung Galaxy S25 5G, Navy, 128 GB", "Samsung s250 cablu"]),
    ).toEqual(["Samsung Galaxy S25 5G, Navy, 128 GB", "Clear case samsung s25 sm 931u"]);
  });

  it("„husă s25”: aici husele sunt chiar ce caută", () => {
    expect(rank("husa s25", ["Samsung Galaxy S25 5G 128 GB", "Husă Guess Galaxy S25 negru"])).toEqual(["Husă Guess Galaxy S25 negru"]);
  });

  it("„telefon samsung”: și telefoanele fără „telefon” în nume", () => {
    expect(rank("telefon samsung", ["Samsung s25 ultra 5g 69 12 256 ds sv", "Televizor Samsung 55 inch"])[0]).toBe(
      "Samsung s25 ultra 5g 69 12 256 ds sv",
    );
  });

  it("„casti sony”: căștile, nu soundbar-ul; „canapele” cere canapele", () => {
    expect(rank("casti sony", ["Sony ht ct80 soundbar", "Casti sony mdr ds6500"])).toEqual(["Casti sony mdr ds6500"]);
    expect(rank("canapele", ["LUGO Masă", "SKEW Canapea, stofă"])).toEqual(["SKEW Canapea, stofă"]);
    expect(rank("sofa", ["LUGO Masă", "SKEW Canapea, stofă"])).toEqual(["SKEW Canapea, stofă"]);
    expect(kindOf("Lenovo 156 inch laptop sleeve")).toBe("Accesorii");
    expect(kindOf("Hardglass iphone 16 pro 63 hardglass 9h")).toBe("Accesorii");
  });

  it("„pro” nu e accesoriu și „mobila” nu e telefon", () => {
    expect(parseQuery("iphone 16 pro").terms.every((t) => t.kind === null)).toBe(true);
    expect(parseQuery("mobila").terms[0]!.kind).toBe("Mobilă");
  });
});

describe("televizoarele, după codul de model", () => {
  it("desface codurile lipite: diagonala și seria", () => {
    expect(modelParts("qe65qn80h")).toEqual(["65", "qn80h"]);
    expect(modelParts("oled65c4")).toEqual(["65", "c4"]);
    expect(modelParts("65ur78003lk")).toEqual(["65", "ur78003lk"]);
    expect(modelParts("kd55x80l")).toEqual(["55", "x80l"]);
    expect(modelParts("samsung")).toEqual([]);
  });

  it("„televizor samsung 65 qn80h” găsește „TV Samsung QE65QN80H”", () => {
    const title = "TV Samsung QE65QN80H";
    expect(scoreTitle(title, parseQuery("televizor samsung 65 qn80h"))).toBeGreaterThan(0);
    expect(scoreTitle(title, parseQuery("tv samsung qn80h"))).toBeGreaterThan(0);
    expect(scoreTitle(title, parseQuery("QE65QN80H"))).toBeGreaterThan(0);
    // Alt diagonal nu e același televizor.
    expect(scoreTitle(title, parseQuery("samsung 75 qn80h"))).toBe(0);
  });
});

describe("același model la alte magazine", () => {
  const s25 = modelKey("Samsung Galaxy S25 5G, Navy, 128 GB, Ca nou");
  it("găsește același model și memorie, chiar scrise altfel", () => {
    expect(sameModelScore(s25, modelKey("Samsung s25 5g 6.2 12 128 ds bk"))).toBeGreaterThan(0);
    expect(sameModelScore(modelKey("Apple iPhone 16 Pro 256GB"), modelKey("Telefon Apple iPhone 16 Pro, 256 GB, Black"))).toBeGreaterThan(0);
  });
  it("nu amestecă variantele, memoria sau husele", () => {
    expect(sameModelScore(s25, modelKey("Samsung s25 ultra 5g 69 12 128 ds sv"))).toBe(0);
    expect(sameModelScore(s25, modelKey("Samsung Galaxy S25 256GB"))).toBe(0);
    expect(sameModelScore(s25, modelKey("Clear case samsung s25"))).toBe(0);
    expect(sameModelScore(modelKey("Apple iPhone 16 128GB"), modelKey("Apple iPhone 16 Pro 128GB"))).toBe(0);
  });
  const same = (a: string, b: string) => sameModelScore(modelKey(a), modelKey(b)) > 0;
  it("caratele, cantitățile și mărimile nu sunt modele", () => {
    expect(same("Lant cu pandantiv din aur alb cu diamante de 0.02ct", "Inel deschis din aur alb cu diamante de 02ct 232572 wh")).toBe(false);
    expect(same("Defy parfum 100 ml", "Versace parfum eros 100 ml")).toBe(false);
    expect(same("Crema sudocrem 125 gr", "Frigider cu congelator mpm 125 cz 11 e 117 l argintiu")).toBe(false);
    expect(same("Canapea bej 150 cm ria actona", "Chanel parfum bleu de chanel 150 ml")).toBe(false);
    expect(same("Anvelopa iarna debica frigo 2 205 55r16 91t", "Anvelopa iarna michelin alpin 7 205 55r16 91t")).toBe(false);
    expect(same("Anvelopa iarna sumitomo wt200 225 55r17 101v", "Anvelopa iarna sumitomo wt200 205 55r16 91h")).toBe(false);
  });
  it("un model scurt nu ajunge fără marcă și tip", () => {
    expect(same("Aspirator vertical mova s7", "Set lentile pentru smartphone levenhuk lens s7")).toBe(false);
    expect(same("Canon eos m6 body", "Canon eos m6 mark ii body")).toBe(false);
    expect(same("Toner canon exv28 yellow", "Toner canon exv28 magenta")).toBe(false);
    expect(same("Casti sony mdr zx110 roz", "Casti over head sony mdr zx110 pink")).toBe(true);
    expect(same("Tigaie tefal unlimited g2550672 28 cm", "Pachet PROMO Tigaie Tefal Unlimited G2550672 & Cuțit K2213244")).toBe(false);
  });
  it("un cod de produs ajunge, chiar cu alt nume", () => {
    expect(same("Tigaie tefal g2550672 28 cm negru", "Tigaie cu inductie unlimited tefal g2550672 aluminiu inox 28cm")).toBe(true);
    expect(same("Ssd crucial bx500 1tb sata iii 2 5", "Ssd crucial bx500 1tb sata iii 25 inch")).toBe(true);
    expect(same("Telefon Xiaomi 14T 256GB", "Xiaomi 14t 12gb 256gb black")).toBe(true);
  });
});
