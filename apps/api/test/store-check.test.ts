import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { catalogItems, products, storeChecks } from "../src/db/schema.ts";
import { StoreChecker } from "../src/store-check.ts";
import { ADMIN_TOKEN, makeApp, type TestApp } from "./helpers.ts";

// Pagini Lidl scrise de mână: JSON-LD cu preț și, la cerere, poză (nu sunt copiate de pe site).
const page = (opts: { price?: string; image?: boolean } = {}) => `<html><head><script type="application/ld+json">{"@type":"Product",
  "name":"Produs de verificat",${opts.image === false ? "" : `"image":"https://www.lidl.ro/poza.jpg",`}
  "offers":{"@type":"Offer",${opts.price === undefined ? `"price":"10.99",` : opts.price}"priceCurrency":"RON"}}</script></head></html>`;

const url = (n: number) => `https://www.lidl.ro/p/produs-${n}/p1000000${n}`;

describe("verificarea zilnică a magazinelor", () => {
  let t: TestApp;
  let checker: StoreChecker;

  beforeEach(async () => {
    t = await makeApp();
    checker = new StoreChecker(t.database.db, t.worker.fetcher, {
      mailer: { send: async (to, subject, text) => void t.mail.push({ to, subject, text }) },
      alertEmail: "alerte@tagwatch.example",
      now: () => t.clock.t,
    });
    for (const n of [1, 2, 3]) {
      await t.database.db.insert(products).values({
        id: `p${n}`,
        store: "lidl",
        externalId: `1000000${n}`,
        url: url(n),
        title: "Produs",
        currency: "RON",
        state: "done",
        lastCheckedAt: t.clock.t,
      });
      t.pages.set(url(n), { status: 200, body: page() });
    }
  });
  afterEach(() => t.close());

  it("pagini bune: ok, fără alertă și fără prețuri salvate", async () => {
    const r = await checker.check("lidl");
    expect(r).toMatchObject({ status: "ok", problems: [] });
    expect(t.mail).toHaveLength(0);
    const [row] = await t.database.db.select().from(storeChecks).where(eq(storeChecks.store, "lidl"));
    expect(row).toMatchObject({ status: "ok", hadImage: true, urls: [url(1), url(2), url(3)].sort() });
  });

  it("o pagină schimbată trimite o alertă o singură dată, apoi una când merge din nou", async () => {
    await checker.check("lidl");
    t.pages.set(url(2), { status: 200, body: page({ price: "" }) });
    expect((await checker.check("lidl")).status).toBe("changed");
    expect(t.mail).toHaveLength(1);
    expect(t.mail[0]).toMatchObject({ to: "alerte@tagwatch.example", subject: "Tagwatch: lidl și-a schimbat pagina" });
    expect(t.mail[0]!.text).toContain(url(2));

    await checker.check("lidl");
    expect(t.mail).toHaveLength(1);

    t.pages.set(url(2), { status: 200, body: page() });
    expect((await checker.check("lidl")).status).toBe("ok");
    expect(t.mail.map((m) => m.subject)).toEqual(["Tagwatch: lidl și-a schimbat pagina", "Tagwatch: lidl merge din nou"]);
  });

  it("robots.txt care nu se poate citi înseamnă „magazinul nu răspunde”, nu reguli schimbate", async () => {
    t.pages.set("https://www.lidl.ro/robots.txt", { status: 500, body: "eroare" });
    const r = await checker.check("lidl");
    expect(r.status).toBe("blocked");
    expect(r.problems).toEqual(["blocat: nu am putut citi robots.txt"]);
  });

  it("robots.txt care chiar interzice paginile de produs e o schimbare", async () => {
    t.pages.set("https://www.lidl.ro/robots.txt", { status: 200, body: "User-agent: *\nDisallow: /p/" });
    const r = await checker.check("lidl");
    expect(r.status).toBe("changed");
    expect(r.problems[0]).toMatch(/^robots.txt nu mai permite /);
  });

  it("la Okian, cărțile de import („BackOrder”, stoc necunoscut) nu înseamnă că pagina și-a pierdut stocul", async () => {
    const book = (n: number) => `https://okian.ro/carte-${n}-978000000000${n}.html`;
    const okian = (availability: string) => `<html><head><script type="application/ld+json">{"@type":"Product",
      "name":"Carte","offers":{"@type":"Offer","price":"67.99","priceCurrency":"RON",
      "availability":"https://schema.org/${availability}"}}</script></head></html>`;
    for (const n of [1, 2, 3]) {
      await t.database.db.insert(catalogItems).values({ store: "okian", externalId: `978000000000${n}`, url: book(n), title: "Carte", search: " carte ", seenAt: new Date(t.clock.t.getTime() - n * 1000) });
      t.pages.set(book(n), { status: 200, body: okian("BackOrder") });
    }
    const r = await checker.check("okian");
    expect(r).toMatchObject({ status: "ok", problems: [] });
  });

  it("la Okian, pagini fără nicio disponibilitate sunt totuși o schimbare", async () => {
    const book = (n: number) => `https://okian.ro/carte-${n}-978000000000${n}.html`;
    const okian = `<html><head><script type="application/ld+json">{"@type":"Product",
      "name":"Carte","offers":{"@type":"Offer","price":"67.99","priceCurrency":"RON"}}</script></head></html>`;
    for (const n of [1, 2, 3]) {
      await t.database.db.insert(catalogItems).values({ store: "okian", externalId: `978000000000${n}`, url: book(n), title: "Carte", search: " carte ", seenAt: new Date(t.clock.t.getTime() - n * 1000) });
      t.pages.set(book(n), { status: 200, body: okian });
    }
    const r = await checker.check("okian");
    expect(r).toMatchObject({ status: "changed", problems: ["nu mai găsim stocul în pagină"] });
  });

  it("poza dispărută de la toate produsele e o schimbare", async () => {
    await checker.check("lidl");
    for (const n of [1, 2, 3]) t.pages.set(url(n), { status: 200, body: page({ image: false }) });
    expect(await checker.check("lidl")).toMatchObject({ status: "changed", problems: ["nu mai găsim poza în pagină"] });
  });

  it("un produs scos de pe site e înlocuit cu unul din catalog", async () => {
    await checker.check("lidl");
    t.pages.delete(url(1));
    await t.database.db
      .insert(catalogItems)
      .values({ store: "lidl", externalId: "10000004", url: url(4), title: "Produs 4", search: " produs 4 " });
    t.pages.set(url(4), { status: 200, body: page() });
    expect((await checker.check("lidl")).status).toBe("ok");
    const [row] = await t.database.db.select().from(storeChecks).where(eq(storeChecks.store, "lidl"));
    expect(row!.urls).toHaveLength(3);
    expect(row!.urls).toContain(url(4));
    expect(row!.urls).not.toContain(url(1));
  });

  it("un produs nou din catalog fără preț (nu se mai vinde) e sărit, nu e o problemă", async () => {
    await t.database.db.delete(products);
    for (const n of [4, 5, 6, 7]) {
      await t.database.db
        .insert(catalogItems)
        .values({ store: "lidl", externalId: `1000000${n}`, url: url(n), title: "Produs", search: " produs ", seenAt: new Date(t.clock.t.getTime() - n * 1000) });
      t.pages.set(url(n), { status: 200, body: page(n === 4 ? { price: "" } : {}) });
    }
    expect(await checker.check("lidl")).toMatchObject({ status: "ok", problems: [] });
    for (const n of [4, 5, 6, 7]) t.pages.set(url(n), { status: 200, body: page({ price: "" }) });
    expect((await checker.check("lidl")).status).toBe("changed");
  });

  it("la un magazin încă neverificat, toate paginile fără preț înseamnă o pagină schimbată", async () => {
    await t.database.db.delete(products);
    await t.database.db.insert(catalogItems).values({ store: "lidl", externalId: "10000004", url: url(4), title: "Produs", search: " produs " });
    t.pages.set(url(4), { status: 200, body: page({ price: "" }) });
    expect((await checker.check("lidl")).status).toBe("changed");
  });

  it("magazinul fără produse de verificat rămâne „empty”, fără alertă", async () => {
    expect((await checker.check("motivi")).status).toBe("empty");
    expect(t.mail).toHaveLength(0);
  });

  it("starea apare în /stores/health, iar problemele doar pentru admin", async () => {
    t.pages.set(url(2), { status: 200, body: page({ price: "" }) });
    await checker.check("lidl");
    type Row = { store: string; check: { status: string; problems: string[] } | null };
    const pub = await t.app.inject({ method: "GET", url: "/api/stores/health" });
    expect((pub.json() as Row[]).find((s) => s.store === "lidl")?.check).toMatchObject({ status: "changed", problems: [] });
    expect((await t.app.inject({ method: "GET", url: "/api/admin/stores" })).statusCode).toBe(404);
    const admin = await t.app.inject({ method: "GET", url: "/api/admin/stores", headers: { "x-admin-token": ADMIN_TOKEN } });
    const lidl = (admin.json() as Row[]).find((s) => s.store === "lidl");
    expect(lidl?.check?.status).toBe("changed");
    expect(lidl?.check?.problems[0]).toContain(url(2));
  });
});
