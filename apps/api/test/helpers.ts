import { PoliteFetcher } from "@tagwatch/scraper";
import { defaultSettings } from "@tagwatch/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { openDatabase, type Database } from "../src/db/index.ts";
import { products, userProducts, users } from "../src/db/schema.ts";
import type { Mailer } from "../src/mailer.ts";
import { Worker } from "../src/worker.ts";

export const APP_URL = "http://localhost:5173";
export const ADMIN_TOKEN = "test-admin-token-0123456789";
export const ADMIN_EMAIL = "sef@test.example";

/** Ce răspunde „magazinul” pentru fiecare URL; ce lipsește întoarce 404 (inclusiv robots.txt: totul permis). */
export type Pages = Map<string, { status: number; body: string; headers?: Record<string, string> }>;

export interface TestApp {
  app: FastifyInstance;
  database: Database;
  worker: Worker;
  pages: Pages;
  /** Ceasul fals: `clock.t` e „acum” pentru worker și fetcher. */
  clock: { t: Date };
  mail: { to: string; subject: string; text: string }[];
  close(): Promise<void>;
}

export async function makeApp(): Promise<TestApp> {
  const database = await openDatabase({ dataDir: "memory" });
  const pages: Pages = new Map();
  const clock = { t: new Date() };
  const fake: typeof fetch = async (input) => {
    const url = String(input instanceof Request ? input.url : input);
    const page = pages.get(url);
    return new Response(page?.body ?? "", { status: page?.status ?? 404, headers: { "content-type": "text/html", ...page?.headers } });
  };
  const fetcher = new PoliteFetcher({ fetch: fake, minDelayMs: 0, jitterMs: 0, sleep: async () => {}, now: () => clock.t.getTime() });
  const worker = new Worker(database.db, { fetcher, now: () => clock.t, random: () => 0 });
  const mail: TestApp["mail"] = [];
  const mailer: Mailer = { send: async (to, subject, text) => void mail.push({ to, subject, text }) };
  const config = { ...loadConfig({}), appUrl: APP_URL, worker: false, adminToken: ADMIN_TOKEN, adminEmails: [ADMIN_EMAIL] };
  const app = await buildApp({ db: database.db, config, worker, mailer });
  return {
    app,
    database,
    worker,
    pages,
    clock,
    mail,
    close: async () => {
      await worker.settle();
      await app.close();
      await database.close();
    },
  };
}

/** Un produs urmărit de `watchers` utilizatori, gata de citit. */
export async function trackedProduct(t: TestApp, url: string, externalId: string, watchers = 1) {
  const id = `p-${externalId}`;
  await t.database.db
    .insert(products)
    .values({ id, store: "forit", externalId, url, title: "Produs", currency: "RON", nextCheckAt: new Date(t.clock.t.getTime() - 1000) });
  for (let i = 0; i < watchers; i++) {
    const userId = `u-${externalId}-${i}`;
    await t.database.db.insert(users).values({ id: userId, email: `${userId}@test.example`, name: "Test", settings: defaultSettings() });
    await t.database.db.insert(userProducts).values({ userId, productId: id });
  }
  return id;
}

export async function productRow(t: TestApp, id: string) {
  const [row] = await t.database.db.select().from(products).where(eq(products.id, id));
  return row!;
}

/** Mută ceasul până la următoarea citire a produsului și rulează o trecere a worker-ului. */
export async function nextRead(t: TestApp, id: string) {
  const row = await productRow(t, id);
  t.clock.t = new Date(row.nextCheckAt.getTime() + 1000);
  await t.worker.tick();
  return productRow(t, id);
}

/** Un client cu cookie, cum e browserul: trimite JSON și ține sesiunea. */
export function client(app: FastifyInstance) {
  let cookie = "";
  const call = async (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.inject({
      method,
      url,
      headers: { "content-type": "application/json", origin: APP_URL, ...(cookie ? { cookie } : {}), ...headers },
      payload: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.cookies.find((c) => c.name === "tw_session");
    if (set) cookie = set.value ? `tw_session=${set.value}` : "";
    return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
  };
  return {
    get: (url: string) => call("GET", url),
    post: (url: string, body?: unknown, headers?: Record<string, string>) => call("POST", url, body, headers),
    put: (url: string, body?: unknown) => call("PUT", url, body),
    patch: (url: string, body?: unknown) => call("PATCH", url, body),
    del: (url: string) => call("DELETE", url),
  };
}
