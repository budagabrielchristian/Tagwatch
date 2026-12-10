import { describe, expect, it } from "vitest";
import { addDays } from "./days";
import type { PricePoint } from "./schemas";
import { computeVerdict } from "./verdict";

const TODAY = "2026-12-10";

/** Istoric zilnic din segmente [de la, până la, preț, preț tăiat?], cu zilele relative la azi. */
function series(...segments: Array<[from: number, to: number, price: number | null, list?: number]>): PricePoint[] {
  const out: PricePoint[] = [];
  const start = Math.min(...segments.map((s) => s[0]));
  for (let off = start; off <= 0; off++) {
    const seg = segments.findLast((s) => off >= s[0] && off <= s[1]);
    out.push({
      day: addDays(TODAY, off),
      priceBani: seg ? seg[2] : null,
      listPriceBani: seg?.[3] ?? null,
    });
  }
  return out;
}

describe("computeVerdict", () => {
  it("întoarce null când azi nu e anunțată nicio reducere", () => {
    expect(computeVerdict(series([-120, 0, 1000]), TODAY)).toBeNull();
    expect(computeVerdict(series([-120, 0, 1000, 1000]), TODAY)).toBeNull();
  });

  it("REALA: prețul e sub minimul de dinainte și sub prețul normal", () => {
    const v = computeVerdict(series([-120, 0, 1000], [-2, 0, 800, 1000]), TODAY);
    expect(v?.code).toBe("REALA");
    expect(v?.since).toBe(addDays(TODAY, -2));
    expect(v?.realPct).toBeCloseTo(0.2);
    expect(v?.advertisedPct).toBeCloseTo(0.2);
  });

  it("ferestrele pornesc de la începutul reducerii, nu de la azi", () => {
    // 20 de zile de reducere: minimul pe ultimele 30 de zile de azi ar include chiar prețul redus.
    const v = computeVerdict(series([-150, 0, 1000], [-19, 0, 800, 1000]), TODAY);
    expect(v?.since).toBe(addDays(TODAY, -19));
    expect(v?.min30Bani).toBe(1000);
    expect(v?.code).toBe("REALA");
  });

  it("FALSA: prețul redus nu e sub minimul din cele 30 de zile dinainte", () => {
    const v = computeVerdict(series([-120, 0, 1000], [-14, -3, 1200], [-2, 0, 1000, 1200]), TODAY);
    expect(v?.code).toBe("FALSA");
    expect(v?.min30Bani).toBe(1000);
  });

  it("UMFLATA: prețul a fost urcat înainte, iar „reducerea” doar îl readuce la normal", () => {
    const v = computeVerdict(series([-130, 0, 1000], [-45, -3, 1300], [-2, 0, 1000, 1300]), TODAY);
    expect(v?.code).toBe("UMFLATA");
    expect(v?.normalBani).toBe(1000);
    expect(v?.realPct).toBeCloseTo(0);
  });

  it("EXAGERATA: reducerea e reală, dar procentul anunțat e de peste două ori cel real", () => {
    const v = computeVerdict(series([-120, 0, 1500], [-2, 0, 1350, 2500]), TODAY);
    expect(v?.code).toBe("EXAGERATA");
    expect(v?.realPct).toBeCloseTo(0.1);
    expect(v?.advertisedPct).toBeCloseTo(0.46);
  });

  it("DATE_INSUFICIENTE când istoricul e prea scurt", () => {
    const v = computeVerdict(series([-11, 0, 900], [-1, 0, 750, 1000]), TODAY);
    expect(v?.code).toBe("DATE_INSUFICIENTE");
    expect(v?.realPct).toBeNull();
    expect(v?.normalBani).toBeNull();
  });

  it("zilele fără stoc nu se numără ca date", () => {
    // Fără stoc 25 din cele 30 de zile dinainte de reducere: acoperire sub 70%.
    const v = computeVerdict(series([-120, 0, 1000], [-30, -6, null], [-2, 0, 800, 1000]), TODAY);
    expect(v?.code).toBe("DATE_INSUFICIENTE");
  });

  it("numără zilele în care prețul tăiat a fost chiar prețul de vânzare", () => {
    const v = computeVerdict(series([-120, 0, 1000], [-2, 0, 800, 1000]), TODAY);
    expect(v?.listPriceSeenDays).toBe(88);
  });
});
