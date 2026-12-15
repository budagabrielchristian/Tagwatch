import {
  addDays,
  conditionOf,
  HONESTY,
  LIVE_STORES,
  productHonesty,
  StoreCode,
  storeHonesty,
  VERDICT_THRESHOLDS,
  type PricePoint,
  type ProductHonesty,
  type StoreHonesty,
} from "@tagwatch/shared";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { AppDeps } from "../app.ts";
import { pricePoints, products } from "../db/schema.ts";
import { HOUR, todayRo } from "../time.ts";

/** Scorurile se recalculează cel mult o dată la atât: istoricul crește cu un preț pe zi. */
const FRESH_FOR = 6 * HOUR;
/** Câte produse citim odată; între loturi lăsăm serverul să răspundă la alte cereri (PGlite e pe firul lui). */
const BATCH = 200;

const yieldToServer = () => new Promise<void>((resolve) => setImmediate(resolve));

/**
 * Scorul de sinceritate al fiecărui magazin, din istoricul produselor urmărite. Doar produsele noi: un resigilat e mai
 * ieftin fiindcă e folosit, nu fiindcă e redus. Calculul rulează cel mult o dată la 6 ore, pentru toate magazinele.
 */
export const storeRoutes = (deps: AppDeps) => async (app: FastifyInstance) => {
  const { db } = deps;
  let cache: { at: number; scores: StoreHonesty[] } | null = null;
  let running: Promise<StoreHonesty[]> | null = null;

  async function computeStore(store: StoreCode, today: string): Promise<StoreHonesty> {
    // Verdictul unei reduceri de acum un an se uită cu 90 de zile mai în urmă.
    const from = addDays(today, -HONESTY.windowDays - 90 - VERDICT_THRESHOLDS.maxCampaignDays);
    const rows = await db
      .select({ id: products.id, title: products.title, condition: products.condition })
      .from(products)
      .where(eq(products.store, store));
    const ids = rows.filter((r) => (r.condition ?? conditionOf(store, r.title)) === "new").map((r) => r.id);
    const items: ProductHonesty[] = [];
    for (let i = 0; i < ids.length; i += BATCH) {
      const chunk = ids.slice(i, i + BATCH);
      const points = await db
        .select({ productId: pricePoints.productId, day: pricePoints.day, priceBani: pricePoints.priceBani, listPriceBani: pricePoints.listPriceBani })
        .from(pricePoints)
        .where(and(inArray(pricePoints.productId, chunk), gte(pricePoints.day, from)))
        .orderBy(asc(pricePoints.day));
      const byProduct = new Map<string, PricePoint[]>();
      for (const p of points) {
        const list = byProduct.get(p.productId) ?? [];
        list.push({ day: p.day, priceBani: p.priceBani, listPriceBani: p.listPriceBani });
        byProduct.set(p.productId, list);
      }
      for (const history of byProduct.values()) items.push(productHonesty(history, today));
      await yieldToServer();
    }
    return storeHonesty(store, items, new Date().toISOString());
  }

  async function scores(): Promise<StoreHonesty[]> {
    if (cache && Date.now() - cache.at < FRESH_FOR) return cache.scores;
    running ??= (async () => {
      try {
        const today = todayRo();
        const out: StoreHonesty[] = [];
        for (const store of LIVE_STORES) out.push(await computeStore(store, today));
        cache = { at: Date.now(), scores: out };
        return out;
      } finally {
        running = null;
      }
    })();
    return running;
  }

  /** Toate magazinele citite acum, pentru pagina „Magazinele”. Public: e și pentru vizitatorii fără cont. */
  app.get("/stores/honesty", () => scores());

  app.get<{ Params: { code: string } }>("/stores/:code/honesty", async (req, reply) => {
    const code = StoreCode.safeParse(req.params.code);
    const found = code.success ? (await scores()).find((s) => s.store === code.data) : undefined;
    if (!found) return reply.code(404).send({ error: "Nu citim prețurile de la acest magazin." });
    return found;
  });
};
