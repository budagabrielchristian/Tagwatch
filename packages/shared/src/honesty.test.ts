import { describe, expect, it } from "vitest";
import { addDays } from "./days";
import { HONESTY, productHonesty, storeHonesty } from "./honesty";
import type { PricePoint } from "./schemas";

const TODAY = "2026-12-10";

/** Istoric zilnic din segmente [de la, până la, preț, preț tăiat?], cu zilele relative la azi. */
function series(...segments: Array<[from: number, to: number, price: number | null, list?: number]>): PricePoint[] {
  const out: PricePoint[] = [];
  const start = Math.min(...segments.map((s) => s[0]));
  for (let off = start; off <= 0; off++) {
    const seg = segments.findLast((s) => off >= s[0] && off <= s[1]);
    out.push({ day: addDays(TODAY, off), priceBani: seg ? seg[2] : null, listPriceBani: seg?.[3] ?? null });
  }
  return out;
}

describe("productHonesty", () => {
  it("fiecare reducere are verdictul din prima ei zi", () => {
    // Una reală (800 sub 1000), apoi una falsă: prețul tăiat apare peste prețul obișnuit, la același preț.
    const h = productHonesty(series([-200, 0, 1000], [-100, -90, 800, 1000], [-10, 0, 1000, 1500]), TODAY);
    expect(h.verdicts.map((v) => v.code)).toEqual(["REALA", "FALSA"]);
    expect(h.verdicts[0]!.realPct).toBeCloseTo(0.2);
    expect(h.discountedDays).toBe(11 + 11);
  });

  it("o reducere fără destul istoric înainte rămâne „date insuficiente”", () => {
    const h = productHonesty(series([-20, 0, 1000], [-5, 0, 900, 1000]), TODAY);
    expect(h.verdicts.map((v) => v.code)).toEqual(["DATE_INSUFICIENTE"]);
  });

  it("numără schimbările de preț doar între zile la rând", () => {
    // 1000 → 900 → (fără stoc) → 950: a doua schimbare n-are o zi anume, deci nu se numără.
    const h = productHonesty(series([-30, -20, 1000], [-19, -10, 900], [-9, -5, null], [-4, 0, 950]), TODAY);
    expect(h.changes).toBe(1);
    expect(h.trackedDays).toBe(11 + 10 + 5);
  });

  it("ignoră reducerile mai vechi de un an", () => {
    const h = productHonesty(series([-500, 0, 1000], [-400, -390, 800, 1000]), TODAY);
    expect(h.verdicts).toEqual([]);
    expect(h.trackedDays).toBe(HONESTY.windowDays + 1);
  });
});

describe("storeHonesty", () => {
  const item = (codes: string[], changes = 0, trackedDays = 60) => ({
    verdicts: codes.map((code) => ({ code: code as "REALA", advertisedPct: 0.3, realPct: code === "REALA" ? 0.2 : 0 })),
    changes,
    trackedDays,
    discountedDays: 6,
  });

  it("sub pragul de reduceri verificate nu dă procent", () => {
    const s = storeHonesty("flip", [item(["REALA", "FALSA", "DATE_INSUFICIENTE"])], TODAY);
    expect(s.checked).toBe(2);
    expect(s.discounts).toBe(3);
    expect(s.realShare).toBeNull();
    expect(s.avgRealPct).toBeNull();
  });

  it("partea reducerilor reale, scăderea medie și ritmul schimbărilor", () => {
    const codes = [...Array(6).fill("REALA"), ...Array(3).fill("FALSA"), "UMFLATA", "DATE_INSUFICIENTE"];
    const s = storeHonesty("flip", [item(codes, 4, 60), item([], 2, 60), item([], 9, 10)], TODAY);
    expect(s.checked).toBe(10);
    expect(s.counts.REALA).toBe(6);
    expect(s.counts.DATE_INSUFICIENTE).toBe(1);
    expect(s.realShare).toBeCloseTo(0.6);
    expect(s.avgAdvertisedPct).toBeCloseTo(0.3);
    expect(s.avgRealPct).toBeCloseTo(0.12);
    // Doar produsele urmărite de cel puțin 30 de zile: (4 + 2) schimbări în 120 de zile.
    expect(s.changesPer30).toBeCloseTo(1.5);
    expect(s.discountedShare).toBeCloseTo(18 / 130);
    expect(s.products).toBe(3);
  });
});
