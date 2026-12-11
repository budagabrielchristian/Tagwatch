import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FORIT_DISCOUNTED } from "../../../packages/scraper/test/fixtures.ts";
import { pricePoints, products, scrapeAttempts } from "../src/db/schema.ts";
import { client, makeApp, type TestApp } from "./helpers.ts";

const URL1 = "https://www.forit.ro/aspirator-test-bp101";
const PASSWORD = "Parola-lunga-123!";

let t: TestApp;
beforeEach(async () => {
  t = await makeApp();
  t.pages.set(URL1, { status: 200, body: FORIT_DISCOUNTED });
});
afterEach(() => t.close());

async function account(email: string) {
  const c = client(t.app);
  expect((await c.post("/api/auth/register", { name: email.split("@")[0], email, password: PASSWORD })).status).toBe(201);
  return c;
}

/** Ana și Bogdan, amândoi cu produsul de la URL1 adăugat; prima citire s-a terminat. */
async function bothTracking() {
  const ana = await account("ana@test.example");
  const bogdan = await account("bogdan@test.example");
  const a = await ana.post("/api/products", { url: URL1 });
  await t.worker.settle();
  const b = await bogdan.post("/api/products", { url: `${URL1}?utm_source=newsletter` });
  await t.worker.settle();
  expect([a.status, b.status]).toEqual([201, 201]);
  return { ana, bogdan, id: a.body.id as string, bId: b.body.id as string };
}

const reads = async (id: string) => (await t.database.db.select().from(scrapeAttempts).where(eq(scrapeAttempts.productId, id))).length;

describe("doi utilizatori pe același produs", () => {
  it("împart același rând și aceeași citire: magazinul e întrebat o singură dată", async () => {
    const { ana, bogdan, id, bId } = await bothTracking();
    expect(bId).toBe(id);
    expect(await t.database.db.select().from(products)).toHaveLength(1);
    expect(await reads(id)).toBe(1);
    expect(await t.database.db.select().from(pricePoints).where(eq(pricePoints.productId, id))).toHaveLength(1);
    for (const c of [ana, bogdan]) {
      const [p] = (await c.get("/api/products")).body;
      expect(p).toMatchObject({ id, priceBani: 103900 });
    }
  });

  it("al doilea „adaugă” al aceluiași om e refuzat și trimite la produsul existent", async () => {
    const { ana, id } = await bothTracking();
    expect(await ana.post("/api/products", { url: URL1 })).toMatchObject({ status: 409, body: { existingId: id } });
  });

  it("dacă unul îl scoate, celălalt îl păstrează cu tot istoricul", async () => {
    const { ana, bogdan, id } = await bothTracking();
    expect((await ana.del(`/api/products/${id}`)).status).toBe(204);
    expect((await ana.get("/api/products")).body).toEqual([]);
    const [p] = (await bogdan.get("/api/products")).body;
    expect(p).toMatchObject({ id, priceBani: 103900 });
    expect((await bogdan.get(`/api/products/${id}`)).body.history.length).toBeGreaterThan(0);
  });

  it("nici ștergerea contului unuia nu-i ia produsul celuilalt", async () => {
    const { ana, bogdan, id } = await bothTracking();
    expect((await ana.del("/api/me")).status).toBe(204);
    expect((await bogdan.get("/api/products")).body.map((p: { id: string }) => p.id)).toEqual([id]);
  });

  it("un produs pe care nu-l urmărește se poate vedea, dar nu apare în lista lui", async () => {
    const { id } = await bothTracking();
    const cristi = await account("cristi@test.example");
    expect((await cristi.get(`/api/products/${id}`)).body).toMatchObject({ id, tracked: false });
    expect((await cristi.get("/api/products")).body).toEqual([]);
  });
});

describe("alerte", () => {
  const anyDrop = (productId: string) => ({ productId, rule: { kind: "any_drop" }, minDropPct: null });

  it("se pune doar pe un produs urmărit", async () => {
    const { id } = await bothTracking();
    const cristi = await account("cristi@test.example");
    expect((await cristi.put("/api/watches", anyDrop(id))).status).toBe(404);
    expect((await cristi.put("/api/watches", anyDrop("p-nu-exista"))).status).toBe(404);
  });

  it("una pe produs: a doua o înlocuiește pe prima", async () => {
    const { ana, id } = await bothTracking();
    const first = await ana.put("/api/watches", anyDrop(id));
    expect(first).toMatchObject({ status: 200, body: { productId: id, rule: { kind: "any_drop" }, active: true } });
    const second = await ana.put("/api/watches", { productId: id, rule: { kind: "below", targetBani: 90000 }, minDropPct: 0.1 });
    expect(second.body).toMatchObject({ id: first.body.id, rule: { kind: "below", targetBani: 90000 }, minDropPct: 0.1 });
    expect((await ana.get("/api/watches")).body).toHaveLength(1);
  });

  it("refuză regulile greșite", async () => {
    const { ana, id } = await bothTracking();
    for (const bad of [
      { productId: id, rule: { kind: "below" }, minDropPct: null },
      { productId: id, rule: { kind: "below", targetBani: -5 }, minDropPct: null },
      { productId: id, rule: { kind: "orice" }, minDropPct: null },
      { productId: id, rule: { kind: "any_drop" }, minDropPct: 0.95 },
    ]) {
      expect((await ana.put("/api/watches", bad)).status).toBe(422);
    }
  });

  it("fiecare își vede și își schimbă doar alertele lui", async () => {
    const { ana, bogdan, id } = await bothTracking();
    const a = (await ana.put("/api/watches", anyDrop(id))).body;
    const b = (await bogdan.put("/api/watches", { productId: id, rule: { kind: "restock" }, minDropPct: null })).body;
    expect(a.id).not.toBe(b.id);
    expect((await ana.get("/api/watches")).body.map((w: { id: string }) => w.id)).toEqual([a.id]);

    // Ana încearcă alerta lui Bogdan: nu există pentru ea, iar a lui rămâne neatinsă.
    expect((await ana.patch(`/api/watches/${b.id}`, { active: false })).status).toBe(404);
    await ana.del(`/api/watches/${b.id}`);
    expect((await bogdan.get("/api/watches")).body).toMatchObject([{ id: b.id, active: true }]);
  });

  it("se poate opri și porni, iar o nouă salvare o pornește din nou", async () => {
    const { ana, id } = await bothTracking();
    const w = (await ana.put("/api/watches", anyDrop(id))).body;
    expect((await ana.patch(`/api/watches/${w.id}`, { active: false })).body).toMatchObject({ active: false });
    expect((await ana.put("/api/watches", anyDrop(id))).body).toMatchObject({ id: w.id, active: true });
    expect((await ana.del(`/api/watches/${w.id}`)).status).toBe(204);
    expect((await ana.get("/api/watches")).body).toEqual([]);
  });

  it("pleacă odată cu produsul scos din listă, fără să le atingă pe ale celorlalți", async () => {
    const { ana, bogdan, id } = await bothTracking();
    await ana.put("/api/watches", anyDrop(id));
    await bogdan.put("/api/watches", anyDrop(id));
    await ana.del(`/api/products/${id}`);
    expect((await ana.get("/api/watches")).body).toEqual([]);
    expect((await bogdan.get("/api/watches")).body).toHaveLength(1);
    // Produsul arată că Bogdan are alertă pe el.
    expect((await bogdan.get("/api/products")).body[0]).toMatchObject({ watching: true });
  });
});
