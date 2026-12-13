import { describe, expect, it } from "vitest";
import { storeState, type StoreHealth } from "./admin";

const base: StoreHealth = {
  store: "lidl",
  scraper: true,
  products: 3,
  attempts24h: 10,
  ok: 10,
  suspect: 0,
  blocked: 0,
  failed: 0,
  notFound: 0,
  successRate: 1,
  avgMs: 800,
  lastOkAt: "2026-12-13T10:00:00Z",
  blockedUntil: null,
  catalogItems: 500,
  catalogAt: "2026-12-12T10:00:00Z",
  catalogError: null,
  check: { status: "ok", problems: [], at: "2026-12-13T09:00:00Z", since: "2026-12-10T09:00:00Z" },
};

describe("starea unui magazin în /admin", () => {
  it("totul bine: bifă, fără text", () => {
    expect(storeState(base)).toEqual({ level: "ok", lines: [] });
  });

  it("pagina schimbată: problemă, cu ce anume", () => {
    const s = storeState({ ...base, check: { ...base.check!, status: "changed", problems: ["nu mai găsim poza în pagină"] } });
    expect(s.level).toBe("bad");
    expect(s.lines).toContain("nu mai găsim poza în pagină");
  });

  it("multe citiri eșuate sau catalog stricat: de urmărit", () => {
    expect(storeState({ ...base, ok: 5, failed: 5, successRate: 0.5 }).level).toBe("warn");
    expect(storeState({ ...base, catalogError: "n-am găsit produse în sitemap" }).lines).toEqual(["Catalog: n-am găsit produse în sitemap"]);
  });

  it("blocat acum: problemă", () => {
    const now = Date.parse("2026-12-13T10:00:00Z");
    expect(storeState({ ...base, blockedUntil: "2026-12-13T10:30:00Z" }, now).level).toBe("bad");
  });

  it("fără scraper: oprit; fără verificare: neverificat", () => {
    expect(storeState({ ...base, scraper: false }).level).toBe("off");
    expect(storeState({ ...base, check: null }).level).toBe("pending");
  });
});
