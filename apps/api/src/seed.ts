import { defaultSettings, type WatchRule } from "@tagwatch/shared";
import { buildHistory, SCENARIOS } from "@tagwatch/shared/demo";
import { eq, inArray } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { pricePoints, products, userProducts, users, watches } from "./db/schema.ts";
import { DEMO_USER_ID } from "./routes/account.ts";
import { DAY, MINUTE, todayRo } from "./time.ts";

/** Produsele din vitrină, vizibile și fără cont: câte unul din fiecare verdict. */
const SHOWCASE = ["headphones", "tv", "laptop", "robot"];

const WATCHES: { key: string; rule: WatchRule }[] = [
  { key: "headphones", rule: { kind: "any_drop" } },
  { key: "blocks", rule: { kind: "below", targetBani: 59999 } },
  { key: "stickvac", rule: { kind: "restock" } },
];

/**
 * Contul demo și vitrina: produse inventate, cu istoric generat față de ziua de azi.
 * Rulează la fiecare pornire cu DEMO_ACCOUNT pornit, ca istoricul să țină pasul cu calendarul.
 */
export async function seedDemo(db: Db, now = new Date()) {
  const today = todayRo(now);
  await db
    .insert(users)
    .values({ id: DEMO_USER_ID, email: "demo@tagwatch.example", name: "Cont demo", passwordHash: null, settings: defaultSettings(), createdAt: new Date(now.getTime() - 46 * DAY) })
    .onConflictDoNothing();

  for (const s of SCENARIOS) {
    const id = `demo-${s.key}`;
    const row = {
      id,
      store: s.store,
      externalId: s.externalId,
      url: s.url,
      title: s.title,
      currency: s.currency,
      state: s.state ?? "done",
      lastCheckedAt: new Date(now.getTime() - (5 + s.key.length * 7) * MINUTE),
      // Blocat: reîncercarea afișată e peste o jumătate de oră. Scraper-ul oricum nu citește produsele demo.
      nextCheckAt: new Date(now.getTime() + (s.state === "blocked" ? 30 * MINUTE : DAY)),
      showcase: SHOWCASE.includes(s.key),
      imageUrl: s.noPhoto ? null : `/demo/${s.key}-640.webp`,
      demo: true,
      createdAt: new Date(now.getTime() - s.addedDaysAgo * DAY),
    } as const;
    await db.insert(products).values(row).onConflictDoUpdate({ target: products.id, set: row });
    await db.delete(pricePoints).where(eq(pricePoints.productId, id));
    const history = buildHistory(s, today).map((p) => ({
      productId: id,
      day: p.day,
      priceBani: p.priceBani,
      listPriceBani: p.listPriceBani,
      inStock: s.stockUnknown ? null : p.priceBani != null,
    }));
    for (let i = 0; i < history.length; i += 500) await db.insert(pricePoints).values(history.slice(i, i + 500));
    await db
      .insert(userProducts)
      .values({ userId: DEMO_USER_ID, productId: id, addedAt: row.createdAt })
      .onConflictDoNothing();
  }

  const ids = WATCHES.map((w) => `demo-${w.key}`);
  const existing = await db.select({ productId: watches.productId }).from(watches).where(inArray(watches.productId, ids));
  for (const w of WATCHES) {
    if (existing.some((e) => e.productId === `demo-${w.key}`)) continue;
    await db.insert(watches).values({ id: `w-demo-${w.key}`, userId: DEMO_USER_ID, productId: `demo-${w.key}`, rule: w.rule }).onConflictDoNothing();
  }
}
