import { adapterFor, STORES } from "@tagwatch/scraper";
import { parseProductUrl, SIMPLE_STORES, StoreCode, titleFromUrl, type SimpleStoreCode } from "@tagwatch/shared";
import { and, eq, gte, max, sql } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { catalogItems, catalogRuns, products, scrapeAttempts, storeChecks } from "../db/schema.ts";
import { newId } from "../security.ts";
import { isAdminUser } from "../session.ts";
import { DAY } from "../time.ts";

const HOSTS: Record<StoreCode, string> = {
  altex: "altex.ro",
  amazon: "www.amazon.de",
  forit: "www.forit.ro",
  carrefour: "carrefour.ro",
  elefant: "www.elefant.ro",
  notino: "www.notino.ro",
  aboutyou: "www.aboutyou.ro",
  epantofi: "epantofi.ro",
  jysk: "jysk.ro",
  ozone: "www.ozone.ro",
  f64: "www.f64.ro",
  mobexpert: "mobexpert.ro",
  ...(Object.fromEntries(SIMPLE_STORES.map((s) => [s.code, new URL(s.origin).host])) as Record<SimpleStoreCode, string>),
};

const CollectInput = z.object({ urls: z.array(z.string().max(2000)).min(1).max(1000) });

export const adminRoutes = (deps: AppDeps) => async (app: FastifyInstance) => {
  const { db } = deps;

  /**
   * Sănătatea fiecărui magazin în ultimele 24 de ore, din jurnalul încercărilor. Fără date despre utilizatori: problemele
   * verificării zilnice (cu linkurile produselor verificate, unele urmărite de cineva) apar doar cu `details`, pentru admin.
   */
  const storesHealth = async (details: boolean) => {
    const since = new Date(Date.now() - DAY);
    const rows = await db
      .select({
        store: scrapeAttempts.store,
        outcome: scrapeAttempts.outcome,
        n: sql<number>`count(*)::int`,
        avgMs: sql<number>`avg(${scrapeAttempts.durationMs})::int`,
        lastAt: max(scrapeAttempts.at),
      })
      .from(scrapeAttempts)
      .where(gte(scrapeAttempts.at, since))
      .groupBy(scrapeAttempts.store, scrapeAttempts.outcome);
    const lastOk = await db
      .select({ store: scrapeAttempts.store, at: max(scrapeAttempts.at) })
      .from(scrapeAttempts)
      .where(eq(scrapeAttempts.outcome, "ok"))
      .groupBy(scrapeAttempts.store);
    const tracked = await db
      .select({ store: products.store, n: sql<number>`count(*)::int` })
      .from(products)
      .groupBy(products.store);
    const catalog = await db
      .select({ store: catalogItems.store, n: sql<number>`count(*)::int` })
      .from(catalogItems)
      .groupBy(catalogItems.store);
    const runs = await db.select().from(catalogRuns);
    const checks = await db.select().from(storeChecks);
    return StoreCode.options.map((store) => {
      const mine = rows.filter((r) => r.store === store);
      const count = (o: string) => mine.find((r) => r.outcome === o)?.n ?? 0;
      const attempts = mine.reduce((a, r) => a + r.n, 0);
      const blockedUntil = deps.worker.fetcher.blockedUntil(HOSTS[store]);
      return {
        store,
        scraper: STORES.some((a) => a.id === store),
        products: tracked.find((t) => t.store === store)?.n ?? 0,
        attempts24h: attempts,
        ok: count("ok"),
        suspect: count("suspect"),
        blocked: count("blocked"),
        failed: count("failed"),
        notFound: count("gone"),
        /** Citiri reușite din cele care au ajuns la pagină (blocările nu se pun: acolo așteptăm). */
        successRate: attempts ? count("ok") / attempts : null,
        avgMs: attempts ? Math.round(mine.reduce((a, r) => a + r.avgMs * r.n, 0) / attempts) : null,
        lastOkAt: lastOk.find((l) => l.store === store)?.at?.toISOString() ?? null,
        blockedUntil: blockedUntil > Date.now() ? new Date(blockedUntil).toISOString() : null,
        /** Produse în catalogul de căutare (din sitemap) și ultima lui reîmprospătare. */
        catalogItems: catalog.find((c) => c.store === store)?.n ?? 0,
        catalogAt: runs.find((r) => r.store === store)?.finishedAt.toISOString() ?? null,
        catalogError: runs.find((r) => r.store === store)?.error ?? null,
        /** Verificarea zilnică pe trei produse cunoscute: ok, changed (pagina schimbată), blocked, empty. */
        check: (() => {
          const c = checks.find((x) => x.store === store);
          if (!c) return null;
          return { status: c.status, problems: details ? c.problems : [], at: c.checkedAt.toISOString(), since: c.since.toISOString() };
        })(),
      };
    });
  };

  app.get("/stores/health", () => storesHealth(false));

  // Admin: un cont din `ADMIN_EMAILS` (conectat) sau tokenul din antet (scripturi, curl).
  const isAdmin = (req: FastifyRequest) => {
    if (isAdminUser(req.user, deps.config.adminEmails)) return true;
    const expected = deps.config.adminToken;
    const given = req.headers["x-admin-token"];
    if (!expected || typeof given !== "string") return false;
    const a = Buffer.from(given);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  };

  /**
   * Colectarea: produse urmărite fără utilizator, ca să avem istoric înainte de reduceri.
   * Linkurile nerecunoscute sau din magazine fără scraper sunt raportate, nu adăugate.
   */
  app.post("/admin/collect", async (req, reply) => {
    if (!isAdmin(req)) return reply.code(404).send({ error: "Nu există." });
    const body = CollectInput.safeParse(req.body);
    if (!body.success) return reply.code(422).send({ error: "Trimite { urls: [...] }, cel mult 1000." });
    const added: string[] = [];
    const existing: string[] = [];
    const rejected: { url: string; reason: string }[] = [];
    for (const url of body.data.urls) {
      const parsed = parseProductUrl(url.trim());
      if (!parsed) {
        rejected.push({ url, reason: "nu e un link de produs recunoscut" });
        continue;
      }
      if (!adapterFor(parsed.canonicalUrl)) {
        rejected.push({ url, reason: `${parsed.store} nu are încă scraper` });
        continue;
      }
      const inserted = await db
        .insert(products)
        .values({
          id: newId("p"),
          store: parsed.store,
          externalId: parsed.externalId,
          url: parsed.canonicalUrl,
          title: titleFromUrl(url) ?? "Produs",
          currency: parsed.store === "amazon" ? "EUR" : "RON",
          collect: true,
        })
        .onConflictDoNothing()
        .returning({ id: products.id });
      if (inserted.length) added.push(parsed.canonicalUrl);
      else {
        await db
          .update(products)
          .set({ collect: true })
          .where(and(eq(products.store, parsed.store), eq(products.externalId, parsed.externalId)));
        existing.push(parsed.canonicalUrl);
      }
    }
    deps.worker.kick();
    return { added: added.length, existing: existing.length, rejected };
  });

  /** Starea magazinelor cu tot cu problemele verificării zilnice, pentru pagina /admin. */
  app.get("/admin/stores", async (req, reply) => {
    if (!isAdmin(req)) return reply.code(404).send({ error: "Nu există." });
    return storesHealth(true);
  });

  /** Verifică acum magazinele (toate sau doar cele din `stores`), ca după o reparație a unui parser. */
  app.post("/admin/stores/check", async (req, reply) => {
    if (!isAdmin(req)) return reply.code(404).send({ error: "Nu există." });
    if (!deps.storeChecker) return reply.code(409).send({ error: "Verificarea e oprită (WORKER=0)." });
    const body = z.object({ stores: z.array(z.string()).optional() }).safeParse(req.body ?? {});
    return { started: deps.storeChecker.checkNow(body.success ? body.data.stores : undefined) };
  });

  /** Recitește acum catalogul de căutare (sitemap-urile), pentru toate magazinele sau doar cele din `stores`. */
  app.post("/admin/catalog/refresh", async (req, reply) => {
    if (!isAdmin(req)) return reply.code(404).send({ error: "Nu există." });
    if (!deps.catalog) return reply.code(409).send({ error: "Catalogul e oprit (CATALOG=0 sau WORKER=0)." });
    const body = z.object({ stores: z.array(z.string()).optional() }).safeParse(req.body ?? {});
    return { started: deps.catalog.refreshNow(body.success ? body.data.stores : undefined) };
  });
};
