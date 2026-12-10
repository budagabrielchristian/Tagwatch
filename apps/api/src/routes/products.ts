import { adapterFor, BlockedError, scrapeProduct } from "@tagwatch/scraper";
import {
  AddProductInput,
  addDays,
  parseProductUrl,
  STORE_DATA,
  titleFromUrl,
  UpsertWatchInput,
  UserSettings,
  type ProductSummary,
  type SearchResult,
  type StoreCode,
  type UserStats,
  type Watch,
} from "@tagwatch/shared";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireUser, type AppDeps } from "../app.ts";
import { products, userProducts, watches } from "../db/schema.ts";
import { asSearchResult, detail, formatVariant, historyFor, summaries, type ProductRow } from "../products.ts";
import { newId } from "../security.ts";
import { MINUTE, todayRo } from "../time.ts";
import { DEMO_USER_ID } from "./account.ts";

/** Litere mici, fără diacritice (inclusiv ş/ţ cu sedilă). Aceeași transformare ca `translate` din căutare. */
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

const STORE_NAME: Record<StoreCode, string> = {
  altex: "Altex",
  amazon: "Amazon",
  forit: "Forit",
  carrefour: "Carrefour",
  elefant: "Elefant",
  notino: "Notino",
  aboutyou: "About You",
  epantofi: "epantofi",
  jysk: "JYSK",
};

/** O verificare cerută de utilizator nu pleacă mai des de atât: magazinul nu trebuie încărcat degeaba. */
const MANUAL_REFRESH_GAP = 5 * MINUTE;

async function trackedRows(deps: AppDeps, userId: string, productId?: string) {
  return deps.db
    .select({ product: products, addedAt: userProducts.addedAt })
    .from(userProducts)
    .innerJoin(products, eq(products.id, userProducts.productId))
    .where(productId ? and(eq(userProducts.userId, userId), eq(products.id, productId)) : eq(userProducts.userId, userId))
    .orderBy(desc(userProducts.addedAt));
}

export async function listFor(deps: AppDeps, userId: string): Promise<ProductSummary[]> {
  return summaries(deps.db, await trackedRows(deps, userId), userId);
}

export async function statsFor(deps: AppDeps, userId: string): Promise<UserStats> {
  const items = await listFor(deps, userId);
  const checked = items.filter((p) => p.verdict && p.verdict.code !== "DATE_INSUFICIENTE");
  const savings = new Map<ProductSummary["currency"], number>();
  for (const p of checked) {
    const v = p.verdict!;
    if (v.code === "REALA" && v.normalBani != null && p.priceBani != null && v.normalBani > p.priceBani) {
      savings.set(p.currency, (savings.get(p.currency) ?? 0) + v.normalBani - p.priceBani);
    }
  }
  const [alerts] = await deps.db
    .select({ n: sql<number>`count(*)::int` })
    .from(watches)
    .where(and(eq(watches.userId, userId), eq(watches.active, true)));
  return {
    tracked: items.length,
    activeAlerts: alerts?.n ?? 0,
    discountsChecked: checked.length,
    misleadingCaught: checked.filter((p) => p.verdict!.code !== "REALA").length,
    realSavings: [...savings].map(([currency, bani]) => ({ currency, bani })),
  };
}

/** Exportul datelor contului (GDPR): produsele cu tot istoricul și alertele. */
export async function exportFor(deps: AppDeps, userId: string) {
  const rows = await trackedRows(deps, userId);
  const list = await summaries(deps.db, rows, userId);
  const history = await historyFor(deps.db, rows.map((r) => r.product.id));
  return {
    products: list.map((p) => ({ ...p, history: history.get(p.id)!.map(({ day, priceBani, listPriceBani }) => ({ day, priceBani, listPriceBani })) })),
    watches: await watchesFor(deps, userId),
  };
}

const toWatch = (w: typeof watches.$inferSelect): Watch => ({
  id: w.id,
  productId: w.productId,
  rule: w.rule,
  minDropPct: w.minDropPct,
  active: w.active,
  createdAt: w.createdAt.toISOString(),
});

async function watchesFor(deps: AppDeps, userId: string): Promise<Watch[]> {
  const rows = await deps.db.select().from(watches).where(eq(watches.userId, userId)).orderBy(desc(watches.createdAt));
  return rows.map(toWatch);
}

/** Previzualizările linkurilor lipite, ținute un sfert de oră: nu cerem aceeași pagină de două ori. */
const previewCache = new Map<string, { at: number; result: SearchResult | null }>();
const PREVIEW_TTL = 15 * MINUTE;

export const productRoutes = (deps: AppDeps) => async (app: FastifyInstance) => {
  const { db } = deps;

  /** Vitrina publică: produsele demonstrative, vizibile și fără cont. */
  app.get("/showcase", async () => {
    const rows = await db.select().from(products).where(eq(products.showcase, true)).orderBy(desc(products.createdAt));
    return summaries(db, rows.map((p) => ({ product: p, addedAt: p.createdAt })), null);
  });

  app.get("/products", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    return listFor(deps, me.id);
  });

  app.get<{ Params: { id: string } }>("/products/:id", async (req, reply) => {
    if (req.user) {
      const [row] = await trackedRows(deps, req.user.id, req.params.id);
      if (row) return detail(db, row.product, row.addedAt, req.user.id);
    }
    // Produsele din vitrină se pot deschide de oricine.
    const [shown] = await db.select().from(products).where(and(eq(products.id, req.params.id), eq(products.showcase, true))).limit(1);
    if (shown) return detail(db, shown, shown.createdAt, req.user?.id ?? null);
    if (!req.user) return reply.code(401).send({ error: "Conectează-te ca să continui." });
    return reply.code(404).send({ error: "Produsul nu există." });
  });

  /**
   * Căutarea după nume, în produsele pe care le urmărește deja cineva (fără index de magazin).
   * `all=1`: toate rezultatele, pentru pagina cu filtre; altfel primele 8.
   */
  app.get<{ Querystring: { q?: string; all?: string } }>("/search", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const words = (req.query.q ?? "").trim().split(/\s+/).filter((w) => w.length >= 2).slice(0, 6);
    if (!words.length) return [];
    const stores = UserSettings.safeParse(me.settings).data?.preferences.stores ?? [];
    const found = await db
      .select()
      .from(products)
      .where(
        and(
          // Fără diacritice și litere mari, ca „casti” să găsească „Căști”.
          ...words.map((w) => sql`translate(lower(${products.title}), 'ăâîșşțţ', 'aaisstt') like ${`%${fold(w).replace(/[%_\\]/g, "\\$&")}%`}`),
          stores.length ? inArray(products.store, stores) : undefined,
          // Produsele demo (linkuri inventate) le vede doar contul demo.
          me.id === DEMO_USER_ID ? undefined : eq(products.demo, false),
          sql`${products.state} <> 'gone'`,
        ),
      )
      .orderBy(desc(products.lastCheckedAt))
      .limit(req.query.all === "1" ? 200 : 8);
    const today = todayRo();
    const history = await historyFor(db, found.map((p) => p.id), addDays(today, -7));
    return found.map((p) => asSearchResult(p, history.get(p.id)!.at(-1)));
  });

  /** Ce știm despre un link lipit înainte de a-l urmări: titlul, prețul și mărimile. Citește pagina acum. */
  app.get<{ Querystring: { url?: string } }>("/preview", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const parsed = parseProductUrl(req.query.url ?? "");
    if (!parsed || !adapterFor(parsed.canonicalUrl)) return null;
    const key = parsed.canonicalUrl;
    const cached = previewCache.get(key);
    if (cached && Date.now() - cached.at < PREVIEW_TTL) return cached.result;
    try {
      const r = await scrapeProduct(deps.worker.fetcher, parsed.canonicalUrl);
      const result: SearchResult | null = r.ok
        ? {
            store: parsed.store,
            externalId: parsed.externalId,
            url: parsed.canonicalUrl,
            title: r.product.title,
            priceBani: r.product.inStock === false ? null : r.product.priceBani,
            currency: parsed.store === "amazon" ? "EUR" : "RON",
            imageUrl: null,
            variants:
              r.product.variants.length > 1
                ? r.product.variants.map((v) => ({ label: v.label, url: v.url ?? parsed.canonicalUrl, priceBani: v.priceBani, inStock: v.inStock }))
                : undefined,
            category: null,
            color: null,
            listPriceBani: STORE_DATA[parsed.store].listPrice ? r.product.listPriceBani : null,
          }
        : null;
      previewCache.set(key, { at: Date.now(), result });
      return result;
    } catch (e) {
      // Magazinul nu răspunde acum: utilizatorul poate adăuga produsul oricum; îl citim la reîncercare.
      if (!(e instanceof BlockedError)) req.log.warn(e);
      return null;
    }
  });

  app.post("/products", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const body = AddProductInput.safeParse(req.body);
    if (!body.success) return reply.code(422).send({ error: "Alege un produs din căutare." });
    const parsed = parseProductUrl(body.data.url);
    if (!parsed) {
      return reply.code(422).send({ error: "Linkul nu pare o pagină de produs dintr-un magazin pe care îl putem verifica." });
    }
    if (!adapterFor(parsed.canonicalUrl)) {
      return reply.code(422).send({ error: `Încă nu putem citi prețurile de la ${STORE_NAME[parsed.store]}. Încearcă alt magazin.` });
    }

    let [product] = await db
      .select()
      .from(products)
      .where(and(eq(products.store, parsed.store), eq(products.externalId, parsed.externalId)))
      .limit(1);
    if (product) {
      const [already] = await db
        .select()
        .from(userProducts)
        .where(and(eq(userProducts.userId, me.id), eq(userProducts.productId, product.id)))
        .limit(1);
      if (already) {
        return reply
          .code(409)
          .send({ error: product.variant ? "Urmărești deja mărimea asta." : "Urmărești deja produsul ăsta.", existingId: product.id });
      }
    } else {
      [product] = await db
        .insert(products)
        .values({
          id: newId("p"),
          store: parsed.store,
          externalId: parsed.externalId,
          url: parsed.canonicalUrl,
          title: body.data.title?.trim() || titleFromUrl(body.data.url) || "Produs nou",
          currency: parsed.store === "amazon" ? "EUR" : "RON",
          variant: formatVariant(body.data.variant),
        })
        // Doi utilizatori care adaugă același produs în aceeași clipă primesc același rând.
        .onConflictDoUpdate({ target: [products.store, products.externalId], set: { url: sql`excluded.url` } })
        .returning();
    }
    const [link] = await db.insert(userProducts).values({ userId: me.id, productId: product!.id }).returning();
    // Un produs nou (sau unul pe care nu-l mai urmărea nimeni) se citește acum, nu peste o zi.
    if (product!.state === "queued" || (product!.lastCheckedAt?.getTime() ?? 0) < Date.now() - 12 * 60 * MINUTE) {
      [product] = await db.update(products).set({ nextCheckAt: new Date() }).where(eq(products.id, product!.id)).returning();
    }
    deps.worker.kick();
    const [summary] = await summaries(db, [{ product: product!, addedAt: link!.addedAt }], me.id);
    return reply.code(201).send(summary);
  });

  app.post<{ Params: { id: string } }>("/products/:id/refresh", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const [row] = await trackedRows(deps, me.id, req.params.id);
    if (!row) return reply.code(404).send({ error: "Produsul nu există." });
    let p: ProductRow = row.product;
    // Un magazin care ne-a blocat se reîncearcă singur la ora stabilită; un produs scos de pe site nu are ce verifica.
    const recent = p.lastCheckedAt && Date.now() - p.lastCheckedAt.getTime() < MANUAL_REFRESH_GAP;
    if (!p.demo && p.state !== "blocked" && p.state !== "gone" && p.state !== "fetching" && !recent) {
      [p] = (await db.update(products).set({ state: "queued", nextCheckAt: new Date() }).where(eq(products.id, p.id)).returning()) as [ProductRow];
      deps.worker.kick();
    }
    const [summary] = await summaries(db, [{ product: p, addedAt: row.addedAt }], me.id);
    return reply.code(202).send(summary);
  });

  app.delete<{ Params: { id: string } }>("/products/:id", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    // Istoricul produsului rămâne pentru ceilalți care îl urmăresc; utilizatorul pierde doar legătura și alerta.
    await db.delete(watches).where(and(eq(watches.userId, me.id), eq(watches.productId, req.params.id)));
    await db.delete(userProducts).where(and(eq(userProducts.userId, me.id), eq(userProducts.productId, req.params.id)));
    return reply.code(204).send();
  });

  app.get("/watches", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    return watchesFor(deps, me.id);
  });

  /** Câte o alertă pe produs: o creează sau o înlocuiește. */
  app.put("/watches", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const body = UpsertWatchInput.safeParse(req.body);
    if (!body.success) return reply.code(422).send({ error: "Alertă invalidă." });
    const [tracked] = await trackedRows(deps, me.id, body.data.productId);
    if (!tracked) return reply.code(404).send({ error: "Produsul nu există." });
    const [w] = await db
      .insert(watches)
      .values({ id: newId("w"), userId: me.id, productId: body.data.productId, rule: body.data.rule, minDropPct: body.data.minDropPct })
      .onConflictDoUpdate({
        target: [watches.userId, watches.productId],
        set: { rule: body.data.rule, minDropPct: body.data.minDropPct, active: true },
      })
      .returning();
    return toWatch(w!);
  });

  app.patch<{ Params: { id: string } }>("/watches/:id", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    const body = z.object({ active: z.boolean() }).safeParse(req.body);
    if (!body.success) return reply.code(422).send({ error: "Alertă invalidă." });
    const [w] = await db
      .update(watches)
      .set({ active: body.data.active })
      .where(and(eq(watches.id, req.params.id), eq(watches.userId, me.id)))
      .returning();
    return w ? toWatch(w) : reply.code(404).send({ error: "Alerta nu există." });
  });

  app.delete<{ Params: { id: string } }>("/watches/:id", async (req, reply) => {
    const me = requireUser(req, reply);
    if (!me) return;
    await db.delete(watches).where(and(eq(watches.id, req.params.id), eq(watches.userId, me.id)));
    return reply.code(204).send();
  });

  /** Telegram vine într-o versiune următoare; deocamdată contul apare nelegat. */
  app.get("/channels/telegram", async (req, reply) => {
    if (!requireUser(req, reply)) return;
    return { linked: false, code: null, available: false };
  });
  app.post("/channels/telegram/:action", async (req, reply) => {
    if (!requireUser(req, reply)) return;
    return reply.code(501).send({ error: "Alertele pe Telegram vin într-o versiune viitoare." });
  });

};
