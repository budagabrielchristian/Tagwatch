import { describe, expect, it } from "vitest";
import { brandOf, kindOf, modelKey, parseQuery, sameModelScore, scoreTitle, stem } from "./search";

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
});
