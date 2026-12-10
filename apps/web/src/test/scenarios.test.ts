import { computeVerdict, parseProductUrl } from "@tagwatch/shared";
import { describe, expect, it } from "vitest";
import { buildHistory, SCENARIOS } from "@/mocks/series";

const TODAY = "2026-12-10";

/** Datele demonstrative trebuie să arate fiecare verdict exact cum spune scenariul. */
describe("scenariile demo", () => {
  it.each(SCENARIOS.map((s) => [s.key, s] as const))("%s", (_key, s) => {
    const v = computeVerdict(buildHistory(s, TODAY), TODAY);
    expect(v?.code ?? null).toBe(s.expected);
  });

  it("acoperă toate verdictele", () => {
    const codes = new Set(SCENARIOS.map((s) => s.expected).filter(Boolean));
    expect([...codes].sort()).toEqual(["DATE_INSUFICIENTE", "EXAGERATA", "FALSA", "REALA", "UMFLATA"]);
  });

  it("folosesc doar coduri demo, recunoscute de parser", () => {
    for (const s of SCENARIOS) {
      expect(s.externalId).toContain("DEMO");
      expect(parseProductUrl(s.url)).toMatchObject({ store: s.store, externalId: s.externalId });
    }
  });
});
