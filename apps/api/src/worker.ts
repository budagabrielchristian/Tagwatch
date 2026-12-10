import { adapterFor, BlockedError, DisallowedError, PoliteFetcher, scrapeProduct, type ScrapedProduct } from "@tagwatch/scraper";
import { STORE_DATA, type ProductVariant } from "@tagwatch/shared";
import { and, asc, eq, exists, lte, ne, or, sql } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { pricePoints, products, userProducts } from "./db/schema.ts";
import { formatVariant, type ProductRow } from "./products.ts";
import { DAY, HOUR, MINUTE, todayRo } from "./time.ts";

/** Cât așteptăm după fiecare rezultat până la următoarea citire. */
export const RECHECK = {
  /** Citire reușită: o dată pe zi, cu până la o oră în plus, ca să nu lovim toate magazinele odată. */
  ok: DAY,
  jitter: HOUR,
  /** Magazinul nu răspunde și nu a dat `Retry-After`: aceeași pauză ca a fetcher-ului. */
  blocked: 30 * MINUTE,
  /** Pagina nu s-a putut citi (poate s-a schimbat structura): mai încercăm de câteva ori pe zi. */
  failed: 6 * HOUR,
  /** Scos de pe site sau interzis de robots.txt: ne uităm o dată pe săptămână dacă s-a schimbat ceva. */
  gone: 7 * DAY,
};

type Outcome =
  | { kind: "ok"; scraped: ScrapedProduct }
  | { kind: "gone" }
  | { kind: "blocked"; until: Date; reason: string }
  | { kind: "failed"; reason: string };

export interface WorkerOptions {
  fetcher?: PoliteFetcher;
  now?: () => Date;
  random?: () => number;
  log?: (msg: string) => void;
  /** Cât de des se uită după produse de citit. */
  intervalMs?: number;
}

/**
 * Scraper-ul care rulează în fundal: ia produsele a căror oră de citire a venit și le citește.
 * Magazinele merg în paralel; în același magazin cererile pleacă una câte una (le ordonează PoliteFetcher).
 */
export class Worker {
  readonly fetcher: PoliteFetcher;
  private readonly now: () => Date;
  private readonly random: () => number;
  private readonly log: (msg: string) => void;
  private readonly intervalMs: number;
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;
  private again = false;

  constructor(
    private readonly db: Db,
    opts: WorkerOptions = {},
  ) {
    this.fetcher = opts.fetcher ?? new PoliteFetcher();
    this.now = opts.now ?? (() => new Date());
    this.random = opts.random ?? Math.random;
    this.log = opts.log ?? (() => {});
    this.intervalMs = opts.intervalMs ?? 15_000;
  }

  async start() {
    // O oprire în timpul unei citiri lasă produsul „fetching”; îl punem înapoi în coadă.
    await this.db.update(products).set({ state: "queued" }).where(eq(products.state, "fetching"));
    this.timer ??= setInterval(() => void this.tick(), this.intervalMs);
    void this.tick();
  }

  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.running;
  }

  /** Un produs nou sau o verificare cerută: nu mai așteptăm intervalul. */
  kick() {
    void this.tick();
  }

  /** O trecere prin produsele scadente. Dacă e deja una în curs, mai face una după ea. */
  tick(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.pass()
      .catch((e) => this.log(`worker: ${e instanceof Error ? e.message : String(e)}`))
      .finally(() => {
        this.running = null;
        if (this.again) {
          this.again = false;
          void this.tick();
        }
      });
    return this.running;
  }

  private async pass() {
    const now = this.now();
    // Doar produsele pe care le urmărește cineva (sau cele din vitrină); cele scoase de pe site, mai rar.
    const due = await this.db
      .select()
      .from(products)
      .where(
        and(
          lte(products.nextCheckAt, now),
          ne(products.state, "fetching"),
          eq(products.demo, false),
          or(
            eq(products.showcase, true),
            exists(this.db.select({ one: sql`1` }).from(userProducts).where(eq(userProducts.productId, products.id))),
          ),
        ),
      )
      .orderBy(asc(products.nextCheckAt))
      .limit(100);
    const byHost = new Map<string, ProductRow[]>();
    for (const p of due) {
      const host = new URL(p.url).host;
      byHost.set(host, [...(byHost.get(host) ?? []), p]);
    }
    await Promise.all([...byHost.values()].map(async (list) => {
      for (const p of list) await this.check(p);
    }));
  }

  /** Citește un produs și salvează rezultatul. */
  async check(p: ProductRow): Promise<void> {
    await this.db.update(products).set({ state: "fetching" }).where(eq(products.id, p.id));
    const outcome = await this.read(p.url);
    await this.save(p, outcome);
  }

  private async read(url: string): Promise<Outcome> {
    if (!adapterFor(url)) return { kind: "failed", reason: "magazin fără scraper încă" };
    try {
      const r = await scrapeProduct(this.fetcher, url);
      return r.ok ? { kind: "ok", scraped: r.product } : { kind: "gone" };
    } catch (e) {
      if (e instanceof BlockedError) return { kind: "blocked", until: new Date(e.until), reason: e.reason };
      if (e instanceof DisallowedError) return { kind: "failed", reason: "robots.txt nu permite pagina" };
      const msg = e instanceof Error ? e.message : String(e);
      if (e instanceof Error && e.name === "ParseError") return { kind: "failed", reason: msg };
      // Timeout, conexiune refuzată: pentru utilizator e tot „magazinul nu răspunde”.
      return { kind: "blocked", until: new Date(this.now().getTime() + RECHECK.blocked), reason: msg };
    }
  }

  private async save(p: ProductRow, o: Outcome) {
    const now = this.now();
    const later = (ms: number) => new Date(now.getTime() + ms);
    if (o.kind === "blocked") {
      this.log(`blocat: ${p.url} (${o.reason}); reîncercăm la ${o.until.toISOString()}`);
      await this.db.update(products).set({ state: "blocked", nextCheckAt: o.until, lastError: o.reason }).where(eq(products.id, p.id));
      return;
    }
    if (o.kind === "failed") {
      this.log(`nu s-a putut citi: ${p.url} (${o.reason})`);
      const robots = o.reason.startsWith("robots") || o.reason.startsWith("magazin fără");
      await this.db
        .update(products)
        .set({ state: "failed", lastCheckedAt: now, nextCheckAt: later(robots ? RECHECK.gone : RECHECK.failed), lastError: o.reason })
        .where(eq(products.id, p.id));
      return;
    }
    if (o.kind === "gone") {
      await this.db
        .update(products)
        .set({ state: "gone", lastCheckedAt: now, nextCheckAt: later(RECHECK.gone), lastError: null })
        .where(eq(products.id, p.id));
      return;
    }

    const s = o.scraped;
    const day = todayRo(now);
    const sold = s.inStock !== false;
    const point = {
      priceBani: sold ? s.priceBani : null,
      listPriceBani: sold && STORE_DATA[p.store].listPrice && s.listPriceBani != null && s.listPriceBani > s.priceBani ? s.listPriceBani : null,
      inStock: s.inStock,
    };
    const variants: ProductVariant[] = s.variants.map((v) => ({ label: v.label, url: v.url ?? p.url, priceBani: v.priceBani, inStock: v.inStock }));
    await this.db
      .insert(pricePoints)
      .values({ productId: p.id, day, ...point })
      .onConflictDoUpdate({ target: [pricePoints.productId, pricePoints.day], set: point });
    await this.db
      .update(products)
      .set({
        title: s.title || p.title,
        variant: p.variant ?? formatVariant(s.variant),
        variants: variants.length > 1 ? variants : null,
        state: "done",
        lastCheckedAt: now,
        nextCheckAt: later(RECHECK.ok + Math.floor(this.random() * RECHECK.jitter)),
        lastError: null,
      })
      .where(eq(products.id, p.id));
  }
}
