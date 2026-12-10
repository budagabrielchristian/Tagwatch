import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FORIT_DISCOUNTED, NO_PRICE } from "../../../packages/scraper/test/fixtures.ts";
import { pricePoints, scrapeAttempts } from "../src/db/schema.ts";
import { HOUR, MINUTE } from "../src/time.ts";
import { RECHECK } from "../src/worker.ts";
import { ADMIN_TOKEN, client, makeApp, nextRead, productRow, trackedProduct, type TestApp } from "./helpers.ts";

const URL1 = "https://www.forit.ro/aspirator-test-bp101";
/** Aceeași pagină, cu prețul de 300 de lei în loc de 1.039 (o scădere de peste 60%). */
const FORIT_300 = FORIT_DISCOUNTED.replace('"price":"1039.00"', '"price":"300.00"').replace("1.039,00", "300,00");

let t: TestApp;
beforeEach(async () => {
  t = await makeApp();
});
afterEach(async () => {
  await t.close();
});

const points = (id: string) => t.database.db.select().from(pricePoints).where(eq(pricePoints.productId, id));
const waited = async (id: string) => (await productRow(t, id)).nextCheckAt.getTime() - t.clock.t.getTime();

describe("worker-ul de scraper", () => {
  it("salvează prețul zilei și revine peste o zi", async () => {
    t.pages.set(URL1, { status: 200, body: FORIT_DISCOUNTED });
    const id = await trackedProduct(t, URL1, "101");
    await t.worker.tick();
    const p = await productRow(t, id);
    expect(p.state).toBe("done");
    expect(p.title).toBe("Aspirator test 3200Pa");
    expect((await points(id))[0]).toMatchObject({ priceBani: 103900, listPriceBani: 126080, inStock: true });
    expect(await waited(id)).toBe(RECHECK.ok);
  });

  it("citește de 4 ori pe zi produsele urmărite de mulți", async () => {
    t.pages.set(URL1, { status: 200, body: FORIT_DISCOUNTED });
    const id = await trackedProduct(t, URL1, "101", 3);
    await t.worker.tick();
    expect(await waited(id)).toBe(RECHECK.busy);
  });

  it("la blocare (429) așteaptă 30 de minute", async () => {
    t.pages.set(URL1, { status: 429, body: "" });
    const id = await trackedProduct(t, URL1, "101");
    await t.worker.tick();
    expect((await productRow(t, id)).state).toBe("blocked");
    expect(await waited(id)).toBe(30 * MINUTE);
  });

  it("un link care n-a mers niciodată e marcat direct scos de pe site", async () => {
    const id = await trackedProduct(t, URL1, "101");
    await t.worker.tick();
    expect((await productRow(t, id)).state).toBe("gone");
  });

  it("un produs citit înainte devine „nu se mai vinde” abia după 3 răspunsuri 404 la rând", async () => {
    t.pages.set(URL1, { status: 200, body: FORIT_DISCOUNTED });
    const id = await trackedProduct(t, URL1, "101");
    await t.worker.tick();
    t.pages.delete(URL1);
    let p = await nextRead(t, id);
    expect([p.state, p.misses, await waited(id)]).toEqual(["done", 1, HOUR]);
    p = await nextRead(t, id);
    expect([p.state, p.misses, await waited(id)]).toEqual(["done", 2, 4 * HOUR]);
    p = await nextRead(t, id);
    expect(p.state).toBe("gone");
  });

  it("o pagină necitibilă: pauza crește 1h → 4h → 24h, iar o citire bună o resetează", async () => {
    t.pages.set(URL1, { status: 200, body: NO_PRICE });
    const id = await trackedProduct(t, URL1, "101");
    await t.worker.tick();
    expect(await waited(id)).toBe(HOUR);
    await nextRead(t, id);
    expect(await waited(id)).toBe(4 * HOUR);
    await nextRead(t, id);
    expect(await waited(id)).toBe(24 * HOUR);
    t.pages.set(URL1, { status: 200, body: FORIT_DISCOUNTED });
    const p = await nextRead(t, id);
    expect([p.state, p.failures]).toEqual(["done", 0]);
  });

  it("un salt de preț de peste 60% e salvat doar dacă se confirmă peste 15 minute", async () => {
    t.pages.set(URL1, { status: 200, body: FORIT_DISCOUNTED });
    const id = await trackedProduct(t, URL1, "101");
    await t.worker.tick();
    t.pages.set(URL1, { status: 200, body: FORIT_300 });
    t.clock.t = new Date(t.clock.t.getTime() + RECHECK.ok + 1000);
    await t.worker.tick();
    let p = await productRow(t, id);
    expect(p.suspectPriceBani).toBe(30000);
    expect(await waited(id)).toBe(15 * MINUTE);
    expect((await points(id)).map((x) => x.priceBani)).toEqual([103900]);

    p = await nextRead(t, id);
    expect(p.suspectPriceBani).toBeNull();
    expect((await points(id)).map((x) => x.priceBani)).toEqual([103900, 30000]);
  });

  it("notează fiecare încercare, iar sănătatea magazinului o arată", async () => {
    t.pages.set(URL1, { status: 200, body: FORIT_DISCOUNTED });
    const id = await trackedProduct(t, URL1, "101");
    await t.worker.tick();
    t.pages.set(URL1, { status: 429, body: "" });
    await nextRead(t, id);
    const attempts = await t.database.db.select().from(scrapeAttempts);
    expect(attempts.map((a) => a.outcome)).toEqual(["ok", "blocked"]);
    const health = await t.app.inject({ method: "GET", url: "/api/stores/health" });
    const forit = health.json().find((s: { store: string }) => s.store === "forit");
    expect(forit).toMatchObject({ scraper: true, products: 1, attempts24h: 2, ok: 1, blocked: 1, successRate: 0.5 });
    const altex = health.json().find((s: { store: string }) => s.store === "altex");
    expect(altex.scraper).toBe(false);
  });
});

describe("colectarea", () => {
  it("fără tokenul de admin ruta nu există", async () => {
    const c = client(t.app);
    expect((await c.post("/api/admin/collect", { urls: [URL1] })).status).toBe(404);
    expect((await c.post("/api/admin/collect", { urls: [URL1] }, { "x-admin-token": "greșit" })).status).toBe(404);
  });

  it("adaugă produsele recunoscute, iar worker-ul le citește fără utilizator", async () => {
    t.pages.set(URL1, { status: 200, body: FORIT_DISCOUNTED });
    const c = client(t.app);
    const res = await c.post(
      "/api/admin/collect",
      { urls: [URL1, URL1, "https://altex.ro/televizor/cpd/TV1/", "https://exemplu.ro/x"] },
      { "x-admin-token": ADMIN_TOKEN },
    );
    expect(res.status).toBe(200);
    expect(res.body.added).toBe(1);
    expect(res.body.existing).toBe(1);
    expect(res.body.rejected).toHaveLength(2);
    // Ora de citire vine de la baza de date („acum” real); ceasul fals al testului o ajunge din urmă.
    t.clock.t = new Date(Date.now() + MINUTE);
    await t.worker.tick();
    await t.worker.tick();
    const all = await t.database.db.select().from(pricePoints);
    expect(all.map((p) => p.priceBani)).toEqual([103900]);
  });
});
