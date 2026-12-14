import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FORIT_DISCOUNTED } from "../../../packages/scraper/test/fixtures.ts";
import { AlertSender, fires, linkTelegram, newTelegramCode, sendAfter } from "../src/alerts.ts";
import { alertEvents, products, users, watches } from "../src/db/schema.ts";
import type { Mailer } from "../src/mailer.ts";
import { TelegramGoneError, type TelegramBot } from "../src/telegram.ts";
import { APP_URL, client, makeApp, nextRead, trackedProduct, type TestApp } from "./helpers.ts";

const URL1 = "https://www.forit.ro/aspirator-test-bp101";
/** Aceeași pagină, cu prețul de 935 de lei în loc de 1.039 (o scădere de 10%). */
const FORIT_935 = FORIT_DISCOUNTED.replace('"price":"1039.00"', '"price":"935.00"').replace("1.039,00", "935,00");
const USER = "u-101-0";

const drop = (was: number | null, now: number | null) => [
  { priceBani: was, inStock: was != null },
  { priceBani: now, inStock: now != null },
] as const;

describe("când sună o alertă", () => {
  it("orice scădere, cu pragul minim", () => {
    expect(fires({ kind: "any_drop" }, null, ...drop(100000, 99000))).toBe(true);
    expect(fires({ kind: "any_drop" }, null, ...drop(100000, 100000))).toBe(false);
    expect(fires({ kind: "any_drop" }, null, ...drop(100000, 110000))).toBe(false);
    expect(fires({ kind: "any_drop" }, 0.1, ...drop(100000, 95000))).toBe(false);
    expect(fires({ kind: "any_drop" }, 0.1, ...drop(100000, 90000))).toBe(true);
    // Fără preț înainte (nu era în stoc), nu e o scădere.
    expect(fires({ kind: "any_drop" }, null, ...drop(null, 90000))).toBe(false);
  });

  it("sub un preț: doar când trece pragul, nu la fiecare citire sub el", () => {
    const rule = { kind: "below", targetBani: 50000 } as const;
    expect(fires(rule, null, ...drop(60000, 50000))).toBe(true);
    expect(fires(rule, null, ...drop(50000, 45000))).toBe(false);
    expect(fires(rule, null, ...drop(null, 45000))).toBe(true);
  });

  it("revine în stoc", () => {
    expect(fires({ kind: "restock" }, null, { priceBani: null, inStock: false }, { priceBani: 1000, inStock: true })).toBe(true);
    expect(fires({ kind: "restock" }, null, { priceBani: 1000, inStock: true }, { priceBani: 900, inStock: true })).toBe(false);
  });
});

describe("orele de liniște", () => {
  const quiet = { enabled: true, from: "22:00", to: "08:00" };
  it("în timpul zilei, alerta pleacă imediat", () => {
    const noon = new Date("2026-12-14T10:00:00Z"); // 12:00 la București
    expect(sendAfter(quiet, noon)).toEqual(noon);
  });
  it("noaptea, așteaptă până la 08:00, ora României", () => {
    const night = new Date("2026-12-14T21:30:00Z"); // 23:30 la București
    expect(sendAfter(quiet, night).toISOString()).toBe("2026-12-15T06:00:00.000Z");
  });
  it("oprite, nu întârzie nimic", () => {
    const night = new Date("2026-12-14T21:30:00Z");
    expect(sendAfter({ ...quiet, enabled: false }, night)).toEqual(night);
  });
});

describe("trimiterea alertelor", () => {
  let t: TestApp;
  let mail: { to: string; subject: string; text: string }[];
  let tg: { chatId: string; text: string }[];
  let tgGone: boolean;
  const mailer: Mailer = { send: async (to, subject, text) => void mail.push({ to, subject, text }) };
  const telegram = {
    username: "TagwatchTestBot",
    send: async (chatId: string, text: string) => {
      if (tgGone) throw new TelegramGoneError("Forbidden: bot was blocked by the user");
      tg.push({ chatId, text });
    },
  } as unknown as TelegramBot;
  const sender = () => new AlertSender(t.database.db, { mailer, telegram, appUrl: APP_URL, now: () => t.clock.t });

  beforeEach(async () => {
    t = await makeApp();
    t.clock.t = new Date("2026-12-14T10:00:00Z");
    mail = [];
    tg = [];
    tgGone = false;
  });
  afterEach(async () => {
    await t.close();
  });

  async function watched(...channels: ("email" | "telegram")[]) {
    t.pages.set(URL1, { status: 200, body: FORIT_DISCOUNTED });
    const id = await trackedProduct(t, URL1, "101");
    await t.database.db.insert(watches).values({ id: "w1", userId: USER, productId: id, rule: { kind: "any_drop" }, channels: channels.length ? channels : ["email"] });
    await t.worker.tick();
    return id;
  }

  it("o scădere de preț pleacă pe email, cu linkul produsului", async () => {
    const id = await watched();
    expect(await sender().flush()).toBe(0);
    t.pages.set(URL1, { status: 200, body: FORIT_935 });
    await nextRead(t, id);
    expect(await sender().flush()).toBe(1);
    expect(mail).toHaveLength(1);
    expect(mail[0]!.to).toBe(`${USER}@test.example`);
    expect(mail[0]!.subject).toBe("A scăzut prețul: Aspirator test 3200Pa");
    expect(mail[0]!.text).toContain("1.039 lei → 935 lei (−10%)");
    expect(mail[0]!.text).toContain(`${APP_URL}/p/${id}`);
    const [w] = await t.database.db.select().from(watches).where(eq(watches.id, "w1"));
    expect(w!.lastSentAt).not.toBeNull();
    // Același preț la citirea următoare nu mai trimite nimic.
    await nextRead(t, id);
    expect(await sender().flush()).toBe(0);
  });

  it("o alertă oprită nu sună", async () => {
    const id = await watched();
    await t.database.db.update(watches).set({ active: false });
    t.pages.set(URL1, { status: 200, body: FORIT_935 });
    await nextRead(t, id);
    expect(await sender().flush()).toBe(0);
  });

  it("pe Telegram, când contul e legat; altfel pe email", async () => {
    const id = await watched("telegram");
    t.pages.set(URL1, { status: 200, body: FORIT_935 });
    await nextRead(t, id);
    // Nelegat: pleacă pe email.
    await sender().flush();
    expect(mail).toHaveLength(1);
    expect(tg).toHaveLength(0);
    const [event] = await t.database.db.select().from(alertEvents);
    expect(event!.sentVia).toBe("email");

    await t.database.db.update(users).set({ telegramChatId: "555" }).where(eq(users.id, USER));
    t.pages.set(URL1, { status: 200, body: FORIT_DISCOUNTED });
    await nextRead(t, id);
    t.pages.set(URL1, { status: 200, body: FORIT_935 });
    await nextRead(t, id);
    await sender().flush();
    expect(tg).toEqual([{ chatId: "555", text: expect.stringContaining(`${APP_URL}/p/${id}`) }]);
  });

  it("pe ambele canale: un email și un mesaj pe Telegram", async () => {
    const id = await watched("email", "telegram");
    await t.database.db.update(users).set({ telegramChatId: "555" }).where(eq(users.id, USER));
    t.pages.set(URL1, { status: 200, body: FORIT_935 });
    await nextRead(t, id);
    expect(await sender().flush()).toBe(2);
    expect(mail).toHaveLength(1);
    expect(tg).toHaveLength(1);
  });

  it("pe ambele canale, cu Telegram nelegat: un singur email, nu două", async () => {
    const id = await watched("email", "telegram");
    t.pages.set(URL1, { status: 200, body: FORIT_935 });
    await nextRead(t, id);
    await sender().flush();
    expect(mail).toHaveLength(1);
    expect(tg).toHaveLength(0);
    // Mesajul pentru Telegram e închis, nu mai așteaptă.
    t.clock.t = new Date(t.clock.t.getTime() + 60 * 60_000);
    await sender().flush();
    expect(mail).toHaveLength(1);
  });

  it("botul blocat dezleagă contul, iar alerta pleacă apoi pe email", async () => {
    const id = await watched("telegram");
    await t.database.db.update(users).set({ telegramChatId: "555" }).where(eq(users.id, USER));
    tgGone = true;
    t.pages.set(URL1, { status: 200, body: FORIT_935 });
    await nextRead(t, id);
    await sender().flush();
    const [u] = await t.database.db.select().from(users).where(eq(users.id, USER));
    expect(u!.telegramChatId).toBeNull();
    t.clock.t = new Date(t.clock.t.getTime() + 10 * 60_000);
    await sender().flush();
    expect(mail).toHaveLength(1);
  });

  it("noaptea, alerta așteaptă dimineața", async () => {
    const id = await watched();
    // Citirea cu prețul scăzut cade la 23:30, ora României (orele de liniște implicite: 22:00–08:00).
    await t.database.db.update(products).set({ nextCheckAt: new Date("2026-12-14T21:29:00Z") }).where(eq(products.id, id));
    t.clock.t = new Date("2026-12-14T21:30:00Z");
    t.pages.set(URL1, { status: 200, body: FORIT_935 });
    await t.worker.tick();
    expect(await sender().flush()).toBe(0);
    t.clock.t = new Date("2026-12-15T06:00:30Z");
    expect(await sender().flush()).toBe(1);
  });
});

describe("legarea de Telegram", () => {
  let t: TestApp;
  beforeEach(async () => {
    t = await makeApp();
  });
  afterEach(async () => {
    await t.close();
  });

  it("fără bot pe server, contul nu se poate lega", async () => {
    const c = client(t.app);
    await c.post("/api/auth/register", { name: "Ana", email: "ana@test.example", password: "Parola-lunga-123!" });
    expect((await c.get("/api/channels/telegram")).body).toMatchObject({ linked: false, available: false });
    expect((await c.post("/api/channels/telegram/link")).status).toBe(503);
  });

  it("codul trimis botului leagă contul; un cod greșit sau expirat, nu", async () => {
    await trackedProduct(t, URL1, "101");
    const now = new Date();
    const code = await newTelegramCode(t.database.db, USER, now);
    expect(await linkTelegram(t.database.db, "777", "GRESIT", now)).toContain("nu e bun");
    expect(await linkTelegram(t.database.db, "777", code, new Date(now.getTime() + 31 * 60_000))).toContain("expirat");
    expect(await linkTelegram(t.database.db, "777", code.toLowerCase(), now)).toContain("Gata");
    const [u] = await t.database.db.select().from(users).where(eq(users.id, USER));
    expect(u!.telegramChatId).toBe("777");
    expect(u!.telegramCode).toBeNull();
  });
});
