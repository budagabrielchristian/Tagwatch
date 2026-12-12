import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pricePoints } from "../src/db/schema.ts";
import { client, makeApp, productRow, type TestApp } from "./helpers.ts";

const URL_ = "https://www.f64.ro/telefon-test/p";
const FLIP = "https://flip.ro/magazin/test/telefon-test/123/";
const ld = (name: string, price: number, stock: string) =>
  `<script type="application/ld+json">{"@type":"Product","name":"${name}","offers":{"@type":"Offer","price":${price},"priceCurrency":"RON","availability":"https://schema.org/${stock}"}}</script>`;

let t: TestApp;
let c: ReturnType<typeof client>;
beforeEach(async () => {
  t = await makeApp();
  c = client(t.app);
  await c.post("/api/auth/register", { name: "Ana", email: "ana@test.example", password: "Parola-lunga-123!" });
});
afterEach(async () => {
  await t.close();
});
const add = async (url: string, body: string) => {
  t.pages.set(url, { status: 200, body });
  const r = await c.post("/api/products", { url, title: "Telefon Test" });
  expect(r.status).toBe(201);
  await t.worker.settle();
  return r.body.id as string;
};

describe("produsele fără stoc", () => {
  it("arată prețul afișat de magazin, dar nu-l pun în istoric", async () => {
    const id = await add(URL_, ld("Telefon Test X1", 1999.99, "OutOfStock"));
    const { body } = await c.get(`/api/products/${id}`);
    expect(body).toMatchObject({ priceBani: null, lastPriceBani: 199999, inStock: false, verdict: null, min30Bani: null });
    expect(body.offers[0]).toMatchObject({ priceBani: null, lastPriceBani: 199999 });
    const [point] = await t.database.db.select().from(pricePoints).where(eq(pricePoints.productId, id));
    expect(point).toMatchObject({ priceBani: null, inStock: false });
    const found = await c.get("/api/search?all=1&q=telefon%20test%20x1");
    expect(found.body[0]).toMatchObject({ priceBani: null, lastPriceBani: 199999 });
  });

  it("în stoc nu există „ultimul preț”", async () => {
    const id = await add(URL_, ld("Telefon Test X1", 1999.99, "InStock"));
    expect((await c.get(`/api/products/${id}`)).body).toMatchObject({ priceBani: 199999, lastPriceBani: null });
  });

  it("Flip: o stare care nu se mai vinde nu ia prețul alteia", async () => {
    const id = await add(`${FLIP}?shape=Bun`, ld("Telefon Test, Ca nou", 2699.99, "InStock"));
    expect((await productRow(t, id)).soldOutPriceBani).toBeNull();
    expect((await c.get(`/api/products/${id}`)).body).toMatchObject({ priceBani: null, lastPriceBani: null, inStock: false });
  });
});
