import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { searchText } from "../src/catalog.ts";
import { catalogItems, products } from "../src/db/schema.ts";
import { client, makeApp, type TestApp } from "./helpers.ts";

let t: TestApp;
beforeEach(async () => {
  t = await makeApp();
});
afterEach(async () => {
  await t.close();
});

const item = (store: "forit" | "ozone" | "f64", externalId: string, title: string) => ({
  store,
  externalId,
  url: `https://example.test/${store}/${externalId}`,
  title,
  search: searchText(title),
  imageUrl: null,
  seenAt: new Date(),
});

describe("același model la alte magazine", () => {
  it("pagina produsului arată modelul găsit după nume, fără variante, altă memorie sau huse", async () => {
    await t.database.db.insert(products).values({
      id: "p-s25",
      store: "flip",
      externalId: "s25",
      url: "https://flip.ro/s25",
      title: "Samsung Galaxy S25 5G, Navy, 128 GB, Ca nou",
      currency: "RON",
    });
    await t.database.db.insert(catalogItems).values([
      item("forit", "501", "Samsung s25 5g 6.2 12 128 ds bk"),
      item("forit", "502", "Clear case samsung s25 sm 931u"),
      item("ozone", "601", "Samsung Galaxy S25 Ultra 5G 256GB"),
      item("ozone", "602", "Samsung Galaxy S25 256GB"),
      item("f64", "701", "Samsung Galaxy S25 128GB Navy"),
    ]);
    const c = client(t.app);
    expect((await c.post("/api/auth/register", { name: "Ana", email: "ana@test.example", password: "Parola-lunga-123!" })).status).toBe(201);

    const res = await c.get("/api/products/p-s25");
    expect(res.status).toBe(200);
    const offers = res.body.offers as { store: string; title?: string; match?: string; productId?: string }[];
    expect(offers[0]).toMatchObject({ store: "flip", match: "own" });
    expect(offers.slice(1).map((o) => `${o.store}:${o.match}`).sort()).toEqual(["f64:name", "forit:name"]);
    expect(offers.find((o) => o.store === "forit")!.title).toBe("Samsung s25 5g 6.2 12 128 ds bk");
    // Ofertele au acum pagină la noi (se pot urmări) și se citesc o dată.
    const forit = offers.find((o) => o.store === "forit")!;
    expect((await c.get(`/api/products/${forit.productId}`)).status).toBe(200);
  });
});
