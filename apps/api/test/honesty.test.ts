import { addDays } from "@tagwatch/shared";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pricePoints, products } from "../src/db/schema.ts";
import { todayRo } from "../src/time.ts";
import { client, makeApp, trackedProduct, type TestApp } from "./helpers.ts";

let t: TestApp;
beforeEach(async () => {
  t = await makeApp();
});
afterEach(async () => {
  await t.close();
});

/** 200 de zile la 1000 de lei, apoi o reducere de 10 zile: reală (800) sau falsă (prețul tăiat umflat, prețul la fel). */
async function withHistory(id: string, real: boolean) {
  const today = todayRo();
  const rows = [];
  for (let off = -200; off <= 0; off++) {
    const sale = off >= -10;
    rows.push({
      productId: id,
      day: addDays(today, off),
      priceBani: sale && real ? 80000 : 100000,
      listPriceBani: sale ? (real ? 100000 : 150000) : null,
      inStock: true,
    });
  }
  await t.database.db.insert(pricePoints).values(rows);
}

describe("scorul de sinceritate al magazinelor", () => {
  it("numără reducerile reale și false, doar la produsele noi, și e public", async () => {
    for (let i = 0; i < 12; i++) {
      const id = await trackedProduct(t, `https://www.forit.ro/produs-test-${i}/p`, `t${i}`);
      await withHistory(id, i < 9);
    }
    // Un resigilat nu intră la socoteală.
    const used = await trackedProduct(t, "https://www.forit.ro/resigilat-test/p", "r1");
    await t.database.db.update(products).set({ condition: "open_box" }).where(eq(products.id, used));
    await withHistory(used, false);

    const c = client(t.app);
    const { status, body } = await c.get("/api/stores/forit/honesty");
    expect(status).toBe(200);
    expect(body).toMatchObject({ store: "forit", products: 12, discounts: 12, checked: 12 });
    expect(body.counts).toMatchObject({ REALA: 9, FALSA: 3 });
    expect(body.realShare).toBeCloseTo(0.75);
    expect(body.avgRealPct).toBeCloseTo((9 * 0.2) / 12);

    const all = await c.get("/api/stores/honesty");
    expect(all.body.map((s: { store: string }) => s.store)).toContain("forit");
    expect((await c.get("/api/stores/amazon/honesty")).status).toBe(404);
  });
});
