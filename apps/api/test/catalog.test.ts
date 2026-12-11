import { STORES } from "@tagwatch/scraper";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CatalogIndexer } from "../src/catalog.ts";
import { catalogItems, catalogRuns, products } from "../src/db/schema.ts";
import { FORIT_DISCOUNTED } from "../../../packages/scraper/test/fixtures.ts";
import { client, makeApp, productRow, trackedProduct, type TestApp } from "./helpers.ts";

const forit = STORES.find((s) => s.id === "forit")!;
const mobexpert = STORES.find((s) => s.id === "mobexpert")!;
const xml = (body: string) => ({ status: 200, body: `<?xml version="1.0" encoding="UTF-8"?>${body}` });

let t: TestApp;
let indexer: CatalogIndexer;
beforeEach(async () => {
  t = await makeApp();
  indexer = new CatalogIndexer(t.database.db, t.worker.fetcher, { now: () => t.clock.t });
  t.pages.set("https://www.forit.ro/robots.txt", {
    status: 200,
    body: "User-agent: *\nDisallow: /cauta/\nSitemap: https://www.forit.ro/sitemap.xml",
  });
  t.pages.set(
    "https://www.forit.ro/sitemap.xml",
    xml(`<sitemapindex>
      <sitemap><loc>https://www.forit.ro/sitemap-images.xml</loc></sitemap>
      <sitemap><loc>https://www.forit.ro/sitemap-products-1.xml</loc></sitemap>
    </sitemapindex>`),
  );
  t.pages.set(
    "https://www.forit.ro/sitemap-products-1.xml",
    xml(`<urlset>
      <url><loc>https://www.forit.ro/casti-wireless-sony-wh1000-bp101</loc></url>
      <url><loc>https://www.forit.ro/aspirator-vertical-dyson-v15-bp102</loc></url>
      <url><loc>https://www.forit.ro/casti-gaming-hyperx-cloud-bp103</loc></url>
      <url><loc>https://www.forit.ro/memorii-usb/</loc></url>
    </urlset>`),
  );
});
afterEach(async () => {
  await t.close();
});

const rows = (store: string) => t.database.db.select().from(catalogItems).where(eq(catalogItems.store, store as "forit"));

describe("catalogul din sitemap-uri", () => {
  it("păstrează doar paginile de produs, cu nume din link, și sare peste sitemap-urile de imagini", async () => {
    expect(await indexer.indexStore(forit)).toBe(3);
    const items = await rows("forit");
    expect(items.map((i) => i.externalId).sort()).toEqual(["101", "102", "103"]);
    expect(items.find((i) => i.externalId === "101")).toMatchObject({
      url: "https://www.forit.ro/casti-wireless-sony-wh1000-bp101",
      title: "Casti wireless sony wh1000",
      search: " casti wireless sony wh1000",
    });
  });

  it("ia poza și numele din sitemap-ul de poze pentru produsele fără poză, și nu le șterge la trecerea următoare", async () => {
    t.pages.set(
      "https://www.forit.ro/sitemap-images.xml",
      xml(`<urlset xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
      <url><loc>https://www.forit.ro/casti-wireless-sony-wh1000-bp101</loc><image:image><image:loc>https://s1.forit.ro/images/products/101.webp</image:loc><image:caption>Căști wireless Sony WH-1000</image:caption></image:image></url>
    </urlset>`),
    );
    expect(await indexer.indexStore(forit)).toBe(3);
    const one = async () => (await rows("forit")).find((r) => r.externalId === "101")!;
    expect(await one()).toMatchObject({
      imageUrl: "https://s1.forit.ro/images/products/101.webp",
      title: "Căști wireless Sony WH-1000",
      search: " casti wireless sony wh 1000",
    });
    expect((await rows("forit")).find((r) => r.externalId === "102")!.imageUrl).toBeNull();

    // A doua trecere: sitemap-ul de produse n-are poze, dar poza și numele bun rămân, fără rescriere.
    const before = (await one()).seenAt.getTime();
    t.clock.t = new Date(t.clock.t.getTime() + 7 * 24 * 60 * 60_000);
    await indexer.indexStore(forit);
    expect(await one()).toMatchObject({ imageUrl: "https://s1.forit.ro/images/products/101.webp", title: "Căști wireless Sony WH-1000" });
    expect((await one()).seenAt.getTime()).toBe(before);
  });

  it("magazinele cerute de mână trec înaintea celor automate, fără a-l întrerupe pe cel în lucru", async () => {
    const order: string[] = [];
    let release!: () => void;
    const firstDone = new Promise<void>((r) => (release = r));
    indexer.indexStore = async (a) => {
      order.push(a.id);
      if (order.length === 1) await firstDone;
      return 0;
    };
    // Coada automată: toate magazinele (nicio trecere încă). Primul intră în lucru imediat.
    const auto = indexer.refreshDue();
    await new Promise((r) => setTimeout(r, 20));
    const working = order[0]!;
    indexer.refreshNow(["bonami", "jysk"]);
    release();
    await auto;
    expect(order[0]).toBe(working);
    expect(working).not.toMatch(/bonami|jysk/);
    expect(order.slice(1, 3)).toEqual(["jysk", "bonami"]);
    expect(new Set(order).size).toBe(order.length);
  });

  it("la o nouă trecere rescrie doar rândurile noi sau schimbate", async () => {
    await indexer.indexStore(forit);
    const before = new Map((await rows("forit")).map((r) => [r.externalId, r.seenAt.getTime()]));
    t.clock.t = new Date(t.clock.t.getTime() + 7 * 24 * 60 * 60_000);
    t.pages.set(
      "https://www.forit.ro/sitemap-products-1.xml",
      xml(`<urlset>
      <url><loc>https://www.forit.ro/casti-wireless-sony-wh1000-bp101</loc></url>
      <url><loc>https://www.forit.ro/aspirator-vertical-dyson-v15s-bp102</loc></url>
      <url><loc>https://www.forit.ro/casti-gaming-hyperx-cloud-bp103</loc></url>
    </urlset>`),
    );
    expect(await indexer.indexStore(forit)).toBe(3);
    const after = await rows("forit");
    const seenAt = (id: string) => after.find((r) => r.externalId === id)!.seenAt.getTime();
    expect(seenAt("101")).toBe(before.get("101"));
    expect(seenAt("103")).toBe(before.get("103"));
    expect(seenAt("102")).toBeGreaterThan(before.get("102")!);
    expect(after.find((r) => r.externalId === "102")!.title).toBe("Aspirator vertical dyson v15s");
  });

  it("ia numele din sitemap când linkul are doar un cod (Shopify)", async () => {
    t.pages.set("https://mobexpert.ro/robots.txt", { status: 200, body: "User-agent: *\nSitemap: https://mobexpert.ro/sitemap.xml" });
    t.pages.set(
      "https://mobexpert.ro/sitemap.xml",
      xml(`<urlset xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
        <url><loc>https://mobexpert.ro/products/900100</loc><image:image><image:loc>https://mobexpert.ro/cdn/shop/files/900100.jpg?v=1</image:loc><image:title>Canapea extensibilă Ștefan</image:title></image:image></url>
        <url><loc>https://mobexpert.ro/products/900101</loc></url>
      </urlset>`),
    );
    expect(await indexer.indexStore(mobexpert)).toBe(1);
    expect((await rows("mobexpert"))[0]).toMatchObject({
      externalId: "900100",
      title: "Canapea extensibilă Ștefan",
      search: " canapea extensibila stefan",
      imageUrl: "https://mobexpert.ro/cdn/shop/files/900100.jpg?v=1",
    });
  });

  it("scoate produsele care nu mai apar în sitemap, doar după o trecere reușită", async () => {
    await indexer.indexStore(forit);
    t.clock.t = new Date(t.clock.t.getTime() + 8 * 86400e3);
    t.pages.set(
      "https://www.forit.ro/sitemap-products-1.xml",
      xml(`<urlset><url><loc>https://www.forit.ro/casti-wireless-sony-wh1000-bp101</loc></url></urlset>`),
    );
    await indexer.indexStore(forit);
    expect((await rows("forit")).map((i) => i.externalId)).toEqual(["101"]);

    // Magazinul ne blochează: catalogul vechi rămâne, iar încercarea e notată ca eșuată.
    t.clock.t = new Date(t.clock.t.getTime() + 8 * 86400e3);
    t.pages.set("https://www.forit.ro/sitemap.xml", { status: 403, body: "<title>403 Forbidden</title>" });
    await indexer.indexStore(forit);
    expect(await rows("forit")).toHaveLength(1);
    const [run] = await t.database.db.select().from(catalogRuns).where(eq(catalogRuns.store, "forit"));
    expect(run?.error).toMatch(/blocat/);
  });

  it("căutarea arată întâi produsele urmărite, cu preț, apoi catalogul, fără dubluri", async () => {
    await indexer.indexStore(forit);
    const id = await trackedProduct(t, "https://www.forit.ro/casti-wireless-sony-wh1000-bp101", "101");
    await t.database.db.update(products).set({ title: "Căști wireless Sony WH-1000" }).where(eq(products.id, id));
    const c = client(t.app);
    expect((await c.post("/api/auth/register", { name: "Ana", email: "ana@test.example", password: "Parola-lunga-123!" })).status).toBe(201);

    const res = await c.get("/api/search?q=casti");
    expect(res.status).toBe(200);
    expect(res.body.map((r: { externalId: string }) => r.externalId)).toEqual(["101", "103"]);
    expect(res.body[1]).toMatchObject({ store: "forit", title: "Casti gaming hyperx cloud", priceBani: null });

    // Un produs urmărit, încă necitit (titlu provizoriu), nu dispare: apare din catalog.
    await t.database.db.update(products).set({ title: "Produs" }).where(eq(products.id, id));
    expect((await c.get("/api/search?q=casti")).body.map((r: { externalId: string }) => r.externalId).sort()).toEqual(["101", "103"]);

    // Începutul cuvintelor, nu mijlocul lor: „hyper” găsește „HyperX”, „yperx” nu.
    expect((await c.get("/api/search?q=hyper")).body.map((r: { externalId: string }) => r.externalId)).toEqual(["103"]);
    expect((await c.get("/api/search?q=yperx")).body).toEqual([]);

    // Fără diacritice și cu mai multe cuvinte.
    const dyson = await c.get("/api/search?q=Aspirator%20DYSON");
    expect(dyson.body.map((r: { externalId: string }) => r.externalId)).toEqual(["102"]);
  });

  it("deschide pagina unui produs din catalog fără să-l urmărești, îi citește prețul și poza, apoi îl poți urmări", async () => {
    await indexer.indexStore(forit);
    const url = "https://www.forit.ro/casti-gaming-hyperx-cloud-bp103";
    t.pages.set(url, {
      status: 200,
      body: FORIT_DISCOUNTED.replace('"sku":"ASP-1",', '"sku":"ASP-1","image":["https://cdn.forit.ro/p/103.jpg"],'),
    });
    const c = client(t.app);
    expect((await c.post("/api/auth/register", { name: "Ana", email: "ana@test.example", password: "Parola-lunga-123!" })).status).toBe(201);

    // Fără cont nu se poate.
    expect((await client(t.app).post("/api/products/open", { url })).status).toBe(401);

    const opened = await c.post("/api/products/open", { url, title: "Casti gaming hyperx cloud" });
    expect(opened.status).toBe(200);
    const id = opened.body.id as string;
    // Citit pe loc (urgent), fără să aștepte trecerea worker-ului, deși nu-l urmărește nimeni.
    await t.worker.settle();
    expect(await productRow(t, id)).toMatchObject({ state: "done", imageUrl: "https://cdn.forit.ro/p/103.jpg" });
    let page = await c.get(`/api/products/${id}`);
    expect(page.status).toBe(200);
    // Nu apare în lista ta.
    expect((await c.get("/api/products")).body).toEqual([]);
    expect(page.body).toMatchObject({ tracked: false, priceBani: 103900, imageUrl: "https://cdn.forit.ro/p/103.jpg" });

    // A doua deschidere dă același produs.
    expect((await c.post("/api/products/open", { url })).body.id).toBe(id);

    // Urmărit: același ID, pagina devine a ta.
    const added = await c.post("/api/products", { url });
    expect(added.status).toBe(201);
    expect(added.body.id).toBe(id);
    page = await c.get(`/api/products/${id}`);
    expect(page.body.tracked).toBeUndefined();

    // După o zi fără deschideri, un produs pe care nu-l urmărește nimeni nu mai e citit.
    await c.del(`/api/products/${id}`);
    const before = (await productRow(t, id)).lastCheckedAt;
    t.clock.t = new Date(Date.now() + 3 * 24 * 60 * 60_000);
    await t.worker.tick();
    expect((await productRow(t, id)).lastCheckedAt).toEqual(before);

    // Linkuri care nu sunt produse se refuză.
    expect((await c.post("/api/products/open", { url: "https://example.com/x" })).status).toBe(422);
  });
});

describe("magazinele citite acum", () => {
  it("lista din shared e aceeași cu cea din scraper (fără itGalaxy, care nu e în aplicație)", async () => {
    const { STORES } = await import("@tagwatch/scraper");
    const { LIVE_STORES } = await import("@tagwatch/shared");
    expect(STORES.map((s) => s.id).filter((id) => id !== "itgalaxy").sort()).toEqual([...LIVE_STORES].sort());
  });
});
