import { describe, expect, it } from "vitest";
import { brandOf, kindOf, parseQuery, scoreTitle } from "./search";
import { compareSizes, sizeInTitle } from "./sizes";
import { repairTitle } from "./titles";

const SHOES = "Încălțăminte";

describe("mărimea din nume", () => {
  const size = (title: string, store?: Parameters<typeof sizeInTitle>[2], kind: string | null = SHOES) => {
    const s = sizeInTitle(title, kind, store);
    return s && [s.base, s.range ? `${s.sizes[0]}–${s.sizes.at(-1)}` : s.sizes[0]];
  };

  it("cum o scrie fiecare magazin", () => {
    expect(size("Sandale femei xti model 48793 culoare albastru marime 40 eu", "elefant")).toEqual(["Sandale femei xti model 48793 culoare albastru", "40"]);
    expect(size("Pantofi cu toc prada culoare maro marime 37 5 eu", "elefant")).toEqual(["Pantofi cu toc prada culoare maro", "37.5"]);
    expect(size("Pantofi adidas culoare negru marime 5 uk", "elefant")).toEqual(["Pantofi adidas culoare negru", "5 UK"]);
    expect(size("Adidasi trussardi bluette eu 45", "elefant")).toEqual(["Adidasi trussardi bluette", "45"]);
    expect(size("Pantofi sport adidas gazelle h02898 44 2 3 negru", "elefant")).toEqual(["Pantofi sport adidas gazelle h02898 negru", "44 2/3"]);
    expect(size("On pantofi alergare cloudflow 5 ivory linen 44", "forit")).toEqual(["On pantofi alergare cloudflow 5 ivory linen", "44"]);
    expect(size("Asics pantofi alergare sonoma 8 gtx grey 425", "forit")).toEqual(["Asics pantofi alergare sonoma 8 gtx grey", "42.5"]);
    expect(size("Pantofi alergare asics gel nimbus 28 negru gri marime 435", "forit")).toEqual(["Pantofi alergare asics gel nimbus 28 negru gri", "43.5"]);
    expect(size("Pantofi de damă new balance 327 mărime 36 bej", "ozone")).toEqual(["Pantofi de damă new balance 327 bej", "36"]);
    expect(size("Papuci dama 36 41", "carrefour")).toEqual(["Papuci dama", "36–41"]);
    expect(size("Papuci SELJA mărimi 35-42 culori variate", "jysk")).toEqual(["Papuci SELJA culori variate", "35–42"]);
  });

  it("numărul modelului nu e mărime", () => {
    expect(size("Asics gel nimbus 28", "elefant")).toBeNull();
    expect(size("Încălțăminte new balance 327", "ozone")).toBeNull();
    expect(size("Nike air max 90", "elefant")).toBeNull();
    expect(size("Televizor samsung 42", "forit", "Televizoare")).toBeNull();
  });

  it("hainele, cu litere", () => {
    expect(size("Tricou barbati negru marimea L", "elefant", "Haine")).toEqual(["Tricou barbati negru", "L"]);
    expect(sizeInTitle("Tricou dama s xxxl", "Haine", "carrefour")!.sizes).toEqual(["S", "M", "L", "XL", "XXL", "3XL"]);
  });

  it("ordinea mărimilor", () => {
    expect(["6 US", "42.5", "5 UK", "9", "42", "42 2/3"].sort(compareSizes)).toEqual(["9", "42", "42.5", "42 2/3", "5 UK", "6 US"]);
    expect(["XL", "S", "M"].sort(compareSizes)).toEqual(["S", "M", "XL"]);
  });
});

describe("numele cu litere pierdute", () => {
  it("Ozone pierde toate literele cu diacritice", () => {
    expect(repairTitle("ozone", "Nc l minte pentru b rba i new balance 327 ro u")).toBe("Încălțăminte pentru bărbați new balance 327 roșu");
    expect(repairTitle("ozone", "Pantofi de dam new balance 327 m rime 36 bej")).toBe("Pantofi de damă new balance 327 mărime 36 bej");
    expect(repairTitle("ozone", "P pu i barbie")).toBe("Păpuși barbie");
    // Un cuvânt din afara listei rămâne cum e.
    expect(repairTitle("ozone", "Can funko pop")).toBe("Can funko pop");
  });
  it("Carrefour pierde ș și ț și are codul la sfârșit", () => {
    expect(repairTitle("carrefour", "Pantofi barba i 40 46 69")).toBe("Pantofi bărbați 40 46");
    expect(repairTitle("carrefour", "Tricou baie i 2 14 ani 69")).toBe("Tricou băieți 2 14 ani");
  });
  it("celelalte magazine nu se schimbă", () => {
    expect(repairTitle("elefant", "Set joc 69")).toBe("Set joc 69");
  });
});

describe("căutarea de pantofi", () => {
  const rank = (q: string, titles: string[]) => {
    const pq = parseQuery(q);
    return titles
      .map((t) => [t, scoreTitle(t, pq)] as const)
      .filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([t]) => t);
  };

  it("„Adidas” e marcă, „adidași” e tip", () => {
    expect(parseQuery("adidas").terms[0]).toMatchObject({ alts: ["adidas$"], kind: null });
    expect(parseQuery("adidasi").terms[0]!.kind).toBe(SHOES);
    expect(kindOf("Adidas gel de dus champions 250 ml")).toBeNull();
    expect(rank("adidas", ["Adidas gel de dus 250 ml", "Ghete guess dama", "Pantofi sport adidas gazelle"])).toEqual([
      "Pantofi sport adidas gazelle",
      "Adidas gel de dus 250 ml",
    ]);
    expect(rank("adidas samba", ["Canapea samba gri", "Pantofi sport femei adidas model sambarose"])).toEqual(["Pantofi sport femei adidas model sambarose"]);
  });

  it("mărimea nu trebuie să apară ca un cuvânt; cine sigur n-o are iese", () => {
    for (const q of ["pantofi nike marimea 42", "pantofi nike 42", "pantofi nike mărimea 42"]) {
      expect(rank(q, ["Pantofi nike pegasus marime 43 eu", "Pantofi nike daybreak", "Pantofi nike revolution marime 42 eu"])).toEqual([
        "Pantofi nike revolution marime 42 eu",
        "Pantofi nike daybreak",
      ]);
    }
    expect(rank("papuci dama 38", ["Papuci dama 36 41", "Papuci dama 40 46"])).toEqual(["Papuci dama 36 41"]);
    expect(parseQuery("pantofi asics 42,5").size).toEqual({ label: "42.5", sure: true });
    expect(parseQuery("tricou marimea L").size).toEqual({ label: "L", sure: true });
  });

  it("un număr poate fi modelul", () => {
    expect(rank("asics gel nimbus 28", ["Asics pantofi gel nimbus 28 negru marime 44 eu", "Asics pantofi gel nimbus 27"])).toEqual([
      "Asics pantofi gel nimbus 28 negru marime 44 eu",
    ]);
    expect(parseQuery("samsung s25").size).toBeNull();
    expect(parseQuery("televizor 42").size).toBeNull();
    expect(parseQuery("chanel nr 5").size).toBeNull();
  });

  it("fără cărți și fără mingi de tenis", () => {
    expect(rank("shoes", ["Ballet shoes paperback", "Pantofi sport dama"])).toEqual(["Pantofi sport dama"]);
    expect(rank("new balance", ["The new teacher book finding balance", "Pantofi new balance 327"])).toEqual(["Pantofi new balance 327"]);
    expect(rank("tenisi", ["Set mingi tenis wilson", "Tenisi copii 25 30"])).toEqual(["Tenisi copii 25 30"]);
    expect(kindOf("Disney regatul de gheata ii carte de colorat")).not.toBe(SHOES);
  });

  it("„adidași bărbați”: pantofii sport înaintea cizmelor", () => {
    expect(rank("adidasi barbati", ["Cizme barbati", "Pantofi sport barbati 40 46"])[0]).toBe("Pantofi sport barbati 40 46");
  });

  it("mărci din mai multe cuvinte și mărci cu nume obișnuite", () => {
    expect(brandOf("Pantofi sport new balance 574")).toBe("New Balance");
    expect(brandOf("Saucony pantofi alergare guide 19")).toBe("Saucony");
    expect(brandOf("On pantofi alergare cloud 6")).toBe("On");
    expect(brandOf("Attack on titan vol 3")).toBeNull();
  });
});
