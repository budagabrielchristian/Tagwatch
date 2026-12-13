import { STORES } from "@tagwatch/scraper";
import type { SearchResult, StoreCode } from "@tagwatch/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CatalogIndexer } from "../src/catalog.ts";
import { catalogItems } from "../src/db/schema.ts";
import { groupSizes } from "../src/routes/products.ts";
import { client, makeApp, type TestApp } from "./helpers.ts";

let t: TestApp;
let c: ReturnType<typeof client>;
beforeEach(async () => {
  t = await makeApp();
  c = client(t.app);
  await c.post("/api/auth/register", { email: "marimi@test.example", password: "Parola-lunga-123!", name: "Ana" });
});
afterEach(async () => {
  await t.close();
});

const item = (store: StoreCode, id: string, title: string) => ({
  store,
  externalId: id,
  url: store === "forit" ? `https://www.forit.ro/${title.toLowerCase().replace(/ /g, "-")}-bp${id}` : `https://www.${store}.ro/${id}`,
  title,
  search: ` ${title.toLowerCase()}`,
});
const find = async (q: string) => (await c.get(`/api/search?all=1&q=${encodeURIComponent(q)}`)).body as SearchResult[];

describe("mărimile în căutare", () => {
  it("același pantof apare o dată, cu mărimile lui în ordine, fiecare cu linkul ei", async () => {
    await t.database.db.insert(catalogItems).values([
      item("forit", "3", "Saucony pantofi alergare guide 19 cobalt navy 425"),
      item("forit", "1", "Saucony pantofi alergare guide 19 cobalt navy 44"),
      item("forit", "2", "Saucony pantofi alergare guide 19 cobalt navy 42"),
      item("forit", "4", "Saucony pantofi alergare guide 19 fuego cyber 44"),
    ]);
    const all = await find("saucony guide 19");
    expect(all.map((r) => r.title).sort()).toEqual([
      "Saucony pantofi alergare guide 19 cobalt navy",
      "Saucony pantofi alergare guide 19 fuego cyber 44",
    ]);
    const grouped = all.find((r) => r.variants)!;
    expect(grouped.variants!.map((v) => v.label)).toEqual(["42", "42.5", "44"]);
    expect(new Set(grouped.variants!.map((v) => v.url)).size).toBe(3);
    expect(all.find((r) => !r.variants)!.sizes).toEqual(["44"]);
    // Cu mărimea în căutare rămân doar cele care o au.
    expect((await find("saucony guide 19 marimea 42")).map((r) => r.externalId)).toEqual(["2"]);
  });

  it("mărimea citită deja își arată prețul în grup; una fără stoc e epuizată", () => {
    const row = (size: string, priceBani: number | null, lastPriceBani: number | null = null, source: "tracked" | "catalog" = "catalog") => ({
      score: 10,
      size: { base: "Saucony guide 19", sizes: [size], range: false },
      r: {
        store: "forit" as const, externalId: size, url: `https://www.forit.ro/x-bp${size}`, title: `Saucony guide 19 ${size}`, priceBani, lastPriceBani,
        currency: "RON" as const, imageUrl: null, category: "Încălțăminte", color: null, listPriceBani: null, source,
      },
    });
    const [g, ...rest] = groupSizes([row("43", 50000, null, "tracked"), row("42", null), row("44", null, 45000, "tracked")]);
    expect(rest).toEqual([]);
    expect(g!.r).toMatchObject({ title: "Saucony guide 19", priceBani: 50000, source: "tracked" });
    expect(g!.r.variants).toMatchObject([
      { label: "42", priceBani: null, inStock: null },
      { label: "43", priceBani: 50000, inStock: true },
      { label: "44", priceBani: null, inStock: false },
    ]);
  });

  it("un interval („36 41”) rămâne un rezultat, cu mărimile pentru filtru", async () => {
    await t.database.db.insert(catalogItems).values([item("carrefour", "9", "Papuci dama 36 38")]);
    expect(await find("papuci dama")).toMatchObject([{ title: "Papuci dama 36 38", sizes: ["36", "37", "38"] }]);
  });
});

describe("numele Ozone", () => {
  it("se repară la citirea catalogului, și cele deja salvate", async () => {
    const ozone = STORES.find((s) => s.id === "ozone")!;
    const url = "https://www.ozone.ro/product/nc-l-minte-pentru-b-rba-i-new-balance-327-ro-u/";
    const id = "nc-l-minte-pentru-b-rba-i-new-balance-327-ro-u";
    t.pages.set("https://www.ozone.ro/robots.txt", { status: 200, body: "User-agent: *\nSitemap: https://www.ozone.ro/sitemap.xml" });
    t.pages.set("https://www.ozone.ro/sitemap.xml", { status: 200, body: `<?xml version="1.0"?><urlset><url><loc>${url}</loc></url></urlset>` });
    await t.database.db.insert(catalogItems).values([{ ...item("ozone", id, "Nc l minte pentru b rba i new balance 327 ro u"), url }]);
    await new CatalogIndexer(t.database.db, t.worker.fetcher, { now: () => t.clock.t }).indexStore(ozone);
    expect(await find("pantofi barbati new balance")).toMatchObject([
      { title: "Încălțăminte pentru bărbați new balance 327 roșu", category: "Încălțăminte", brand: "New Balance" },
    ]);
  });
});
