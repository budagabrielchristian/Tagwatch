import { conditionOf, hasGrades, LIVE_STORES, modelKey, needsGrade, sameModelScore, type Condition, type StoreCode } from "@tagwatch/shared";
import { and, inArray, ne, sql } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { catalogItems, products } from "./db/schema.ts";
import { MINUTE } from "./time.ts";

/** Același model, găsit după nume la alt magazin (din catalog sau dintre produsele deja citite). */
export interface ModelMatch {
  store: StoreCode;
  externalId: string;
  url: string;
  title: string;
  imageUrl: string | null;
  condition: Condition;
  score: number;
}

/** Câte magazine arătăm (cel mai bun rezultat din fiecare). */
const MAX_STORES = 6;
/** Potrivirile unui produs se țin minte o vreme: pagina se reîncarcă des cât timp se citește prețul. */
const CACHE_MS = 30 * MINUTE;
const cache = new Map<string, { at: number; matches: ModelMatch[] }>();

const likeSafe = (s: string) => s.replace(/[%_\\]/g, "\\$&");

/**
 * Același model la alte magazine, după nume: aceeași marcă, aceleași cuvinte de model („s25”, „16”), aceeași
 * variantă („Ultra”, „Pro”) și aceeași memorie, când numele o spun. Fără accesorii. Cel mult unul pe magazin și pe
 * stare: un magazin poate avea și varianta nouă, și una resigilată.
 */
export async function findSameModel(db: Db, p: { id: string; store: StoreCode; title: string }): Promise<ModelMatch[]> {
  const hit = cache.get(p.id);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.matches;

  const key = modelKey(p.title);
  let matches: ModelMatch[] = [];
  if (key.model.length) {
    const tokens = [...(key.brand ? [key.brand] : []), ...key.model].slice(0, 5);
    const stores = LIVE_STORES.filter((s) => s !== p.store);
    const [fromCatalog, fromProducts] = await Promise.all([
      db
        .select()
        .from(catalogItems)
        .where(
          and(
            ...tokens.map((t) => sql`${catalogItems.search} like ${`% ${likeSafe(t)}%`}`),
            inArray(catalogItems.store, stores),
          ),
        )
        .orderBy(sql`length(${catalogItems.title})`)
        .limit(400),
      db
        .select()
        .from(products)
        .where(
          and(
            ...tokens.map((t) => sql`translate(lower(${products.title}), 'ăâîșşțţ', 'aaisstt') like ${`%${likeSafe(t)}%`}`),
            ne(products.store, p.store),
            sql`${products.state} <> 'gone'`,
            sql`${products.demo} = false`,
          ),
        )
        .limit(100),
    ]);
    const best = new Map<string, ModelMatch>();
    for (const c of [...fromProducts, ...fromCatalog]) {
      // Stările unui dispozitiv (Flip) sunt pe pagina lui: aici intră pagina, nu fiecare stare.
      if (!stores.includes(c.store) || (hasGrades(c.store) && !needsGrade(c))) continue;
      const score = sameModelScore(key, modelKey(c.title));
      if (score <= 0) continue;
      const condition = ("condition" in c ? c.condition : null) ?? conditionOf(c.store, c.title);
      const slot = `${c.store}|${condition}`;
      const prev = best.get(slot);
      if (prev && prev.score >= score) continue;
      best.set(slot, { store: c.store, externalId: c.externalId, url: c.url, title: c.title, imageUrl: c.imageUrl, condition, score });
    }
    matches = [...best.values()].sort((a, b) => b.score - a.score).slice(0, MAX_STORES);
  }
  cache.set(p.id, { at: Date.now(), matches });
  return matches;
}
