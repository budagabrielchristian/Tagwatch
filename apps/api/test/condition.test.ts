import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { searchText } from "../src/catalog.ts";
import { catalogItems, products } from "../src/db/schema.ts";
import { client, makeApp, productRow, type TestApp } from "./helpers.ts";

const PAGE = "https://flip.ro/magazin/samsung/telefon-mobil-samsung-galaxy-s25-5g-128gb-navy/75269713/";
const TITLE = "Samsung Galaxy S25 5G, Navy, 128 GB";
const html = `<script type="application/ld+json">{"@type":"Product","name":"${TITLE}, Ca nou","offers":{"@type":"Offer","price":2699.99,"priceCurrency":"RON","itemCondition":"https://schema.org/UsedCondition","availability":"https://schema.org/InStock"}}</script>
<script id="__NEXT_DATA__" type="application/json">{"a":[{"name":"shape","items":[{"value":"BUN","inStock":true,"product":{"price":2449.99}},{"value":"CA_NOU","inStock":true,"product":{"price":2699.99}}]}]}</script>`;

let t: TestApp;
let c: ReturnType<typeof client>;
beforeEach(async () => {
  t = await makeApp();
  c = client(t.app);
  await c.post("/api/auth/register", { name: "Ana", email: "ana@test.example", password: "Parola-lunga-123!" });
  for (const u of [PAGE, `${PAGE}?shape=Bun`]) t.pages.set(u, { status: 200, body: html });
});
afterEach(async () => {
  await t.close();
});

const item = (store: "forit" | "flip", externalId: string, title: string, url = `https://example.test/${externalId}`) => ({
  store, externalId, url, title, search: searchText(title), imageUrl: null, seenAt: new Date(),
});

describe("starea produselor", () => {
  it("Flip: se urmărește o stare anume, cu prețul ei", async () => {
    expect((await c.post("/api/products", { url: PAGE })).status).toBe(422);
    const added = await c.post("/api/products", { url: `${PAGE}?shape=Bun`, title: TITLE, variant: "Bun" });
    expect(added.status).toBe(201);
    await t.worker.settle();
    const row = await productRow(t, added.body.id);
    expect(row).toMatchObject({ externalId: "75269713:bun", variant: "Bun", condition: "refurbished", title: TITLE });
    const page = await c.get(`/api/products/${row.id}`);
    expect(page.body).toMatchObject({ priceBani: 244999, condition: "refurbished" });
    expect(page.body.offers[0]).toMatchObject({ condition: "refurbished", grade: "Bun" });
  });

  it("pagina fără stare arată stările, iar oferta e cea mai ieftină, cu linkul ei", async () => {
    const { body } = await c.post("/api/products/open", { url: PAGE, title: TITLE });
    await t.worker.settle();
    const page = await c.get(`/api/products/${body.id}`);
    expect(page.body.variants.map((v: { label: string }) => v.label)).toEqual(["Bun", "Ca nou"]);
    expect(page.body.offers[0]).toMatchObject({ grade: "Bun", priceBani: 244999, url: `${PAGE}?shape=Bun` });
  });

  it("căutarea marchează starea, pune noile întâi și înțelege „recondiționat” și „resigilat”", async () => {
    await t.database.db.insert(catalogItems).values([
      item("flip", "75269713", "Telefon mobil samsung galaxy s25 5g 128gb navy", PAGE),
      item("forit", "1", "Samsung galaxy s25 5g 128gb telefon mobil navy"),
      item("forit", "2", "Resigilat samsung galaxy s25 5g 128gb telefon mobil"),
    ]);
    const find = async (q: string) =>
      ((await c.get(`/api/search?all=1&q=${encodeURIComponent(q)}`)).body as { store: string; externalId: string; condition: string }[]).map((r) => `${r.store}:${r.condition}`);
    const all = await find("samsung galaxy s25");
    expect(all[0]).toBe("forit:new");
    expect([...all].sort()).toEqual(["flip:refurbished", "forit:new", "forit:open_box"]);
    expect(await find("samsung s25 recondiționat")).toEqual(["flip:refurbished"]);
    expect(await find("samsung s25 resigilat")).toEqual(["forit:open_box"]);
    expect(await find("resigilate")).toEqual(["forit:open_box"]);
  });

  it("mai multe stări citite ale aceluiași dispozitiv sunt un singur rezultat", async () => {
    await c.post("/api/products", { url: `${PAGE}?shape=Bun`, title: TITLE, variant: "Bun" });
    await t.worker.settle();
    await t.database.db.insert(catalogItems).values([item("flip", "75269713", "Telefon mobil samsung galaxy s25 5g 128gb navy", PAGE)]);
    const { body } = await c.get("/api/search?all=1&q=samsung%20s25");
    expect(body).toHaveLength(1);
    expect(body[0]).toMatchObject({ externalId: "75269713", url: PAGE, priceBani: 244999 });
  });

  it("migrarea mută produsele Flip deja citite pe starea din numele lor", async () => {
    await t.database.db.insert(products).values([
      { id: "a", store: "flip", externalId: "1", url: "https://flip.ro/magazin/x/y/1/", title: "Telefon X, 128 GB, Foarte bun", currency: "RON" },
      { id: "b", store: "flip", externalId: "2", url: "https://flip.ro/magazin/x/y/2/", title: "Telefon necitit", currency: "RON" },
    ]);
    // Coloana `demo` a ieșit mai târziu (0016); fără produse demo, condiția ei nu mai schimbă nimic.
    const migration = readFileSync(new URL("../drizzle/0011_flip_grades.sql", import.meta.url), "utf8").replace(/\s*AND p\."demo" = false/, "");
    await t.database.db.execute(sql.raw(migration));
    expect(await productRow(t, "a")).toMatchObject({
      externalId: "1:foarte-bun", url: "https://flip.ro/magazin/x/y/1/?shape=Foarte%20bun", variant: "Foarte bun", title: "Telefon X, 128 GB",
    });
    expect(await productRow(t, "b")).toMatchObject({ externalId: "2", variant: null });
  });
});
