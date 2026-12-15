import { adapterFor, BlockedError, DisallowedError, PoliteFetcher, scrapeProduct, type Priority, type ScrapedProduct } from "@tagwatch/scraper";
import { addDays, hasGrades, STORE_DATA, type ProductVariant } from "@tagwatch/shared";
import { and, asc, desc, eq, exists, gte, isNotNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { queueAlerts } from "./alerts.ts";
import type { Db } from "./db/index.ts";
import { pricePoints, products, scrapeAttempts, userProducts } from "./db/schema.ts";
import { formatVariant, type ProductRow } from "./products.ts";
import { DAY, HOUR, MINUTE, todayRo } from "./time.ts";

/** Cât așteptăm după fiecare rezultat până la următoarea citire. */
/** Cât timp după o deschidere a paginii îl mai citim pe un produs neurmărit. */
export const VIEWED_FOR = 24 * 60 * 60_000;

export const RECHECK = {
  /** Citire reușită, produs liniștit: o dată pe zi. */
  ok: DAY,
  /** Produs urmărit de mulți sau cu prețul mișcat în ultima săptămână: de 4 ori pe zi. */
  busy: 6 * HOUR,
  /** Câți utilizatori fac un produs „urmărit de mulți”. */
  busyWatchers: 3,
  /** Până la 10% în plus, ca să nu lovim toate magazinele în același minut. */
  jitter: 0.1,
  /** Magazinul nu răspunde și nu a dat `Retry-After`: aceeași pauză ca a fetcher-ului. */
  blocked: 30 * MINUTE,
  /** Pagina nu s-a putut citi: pauza crește cu fiecare eșec la rând. */
  failed: [HOUR, 4 * HOUR, DAY],
  /** 404 la rând: abia al treilea înseamnă „nu se mai vinde”; până atunci reîncercăm. */
  missesForGone: 3,
  missed: [HOUR, 4 * HOUR],
  /** Scos de pe site sau interzis de robots.txt: ne uităm o dată pe săptămână dacă s-a schimbat ceva. */
  gone: 7 * DAY,
  /** Un preț care sare cu mai mult de atât față de ultimul e verificat din nou înainte de a-l salva. */
  suspectJump: 0.6,
  suspect: 15 * MINUTE,
  /** Cât păstrăm jurnalul încercărilor. */
  keepAttempts: 30 * DAY,
};

type Outcome =
  | { kind: "ok"; scraped: ScrapedProduct }
  | { kind: "gone" }
  | { kind: "blocked"; until: Date; reason: string }
  | { kind: "failed"; reason: string; permanent: boolean };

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
  private lastCleanup = 0;
  /** Produsele citite acum (de trecere sau urgent): nu le citim de două ori în paralel. */
  private readonly inFlight = new Set<string>();
  /** Când a fost citit fiecare produs în afara trecerii (urgent), ca trecerea în curs să-l sară. */
  private readonly readUrgently = new Map<string, number>();
  private readonly urgent = new Set<Promise<void>>();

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
    await this.settle();
  }

  /** Așteaptă citirile urgente pornite (pentru oprire și teste). */
  async settle() {
    while (this.urgent.size) await Promise.all([...this.urgent]);
  }

  /**
   * Un produs nou, deschis sau o verificare cerută: cu `productId`, îl citim imediat, în fața celorlalte cereri la
   * magazin, fără să așteptăm trecerea în curs (care poate dura minute). Fără ID, doar pornim o trecere.
   */
  kick(productId?: string) {
    if (!productId) {
      void this.tick();
      return;
    }
    const job = this.readNow(productId)
      .catch((e) => this.log(`worker: ${e instanceof Error ? e.message : String(e)}`))
      .finally(() => this.urgent.delete(job));
    this.urgent.add(job);
  }

  private async readNow(productId: string) {
    if (this.inFlight.has(productId)) return;
    const [p] = await this.db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (!p || p.state === "fetching" || p.state === "blocked" || p.state === "gone") return;
    // Rutele pun `nextCheckAt` pe „acum” când produsul trebuie citit; altfel are deja un preț recent.
    if (p.nextCheckAt.getTime() > Math.max(this.now().getTime(), Date.now())) return;
    await this.check(p, "high");
    this.readUrgently.set(p.id, Date.now());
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
    await this.cleanup(now);
    // Doar produsele pe care le urmărește cineva, cele din vitrină sau din colectare.
    const due = await this.db
      .select()
      .from(products)
      .where(
        and(
          lte(products.nextCheckAt, now),
          ne(products.state, "fetching"),
          or(
            eq(products.collect, true),
            // Deschis în ultima zi de cineva care nu-l urmărește: îl citim, ca pagina să aibă preț.
            gte(products.viewedAt, new Date(now.getTime() - VIEWED_FOR)),
            exists(this.db.select({ one: sql`1` }).from(userProducts).where(eq(userProducts.productId, products.id))),
          ),
        ),
      )
      .orderBy(asc(products.nextCheckAt))
      .limit(200);
    const passStart = Date.now();
    for (const [id, at] of this.readUrgently) if (at < passStart - HOUR) this.readUrgently.delete(id);
    const byHost = new Map<string, ProductRow[]>();
    for (const p of due) {
      const host = new URL(p.url).host;
      byHost.set(host, [...(byHost.get(host) ?? []), p]);
    }
    await Promise.all(
      [...byHost.values()].map(async (list) => {
        for (const p of list) {
          // Citit urgent cât timp trecerea aștepta la rând: are deja prețul de azi.
          if ((this.readUrgently.get(p.id) ?? 0) >= passStart) continue;
          await this.check(p);
        }
      }),
    );
  }

  /** O dată pe oră: jurnalul încercărilor mai vechi de 30 de zile pleacă. */
  private async cleanup(now: Date) {
    if (now.getTime() - this.lastCleanup < HOUR) return;
    this.lastCleanup = now.getTime();
    await this.db.delete(scrapeAttempts).where(lt(scrapeAttempts.at, new Date(now.getTime() - RECHECK.keepAttempts)));
  }

  /** Citește un produs și salvează rezultatul. */
  async check(p: ProductRow, priority: Priority = "normal"): Promise<void> {
    if (this.inFlight.has(p.id)) return;
    this.inFlight.add(p.id);
    try {
      await this.checkOnce(p, priority);
    } finally {
      this.inFlight.delete(p.id);
    }
  }

  private async checkOnce(p: ProductRow, priority: Priority): Promise<void> {
    await this.db.update(products).set({ state: "fetching" }).where(eq(products.id, p.id));
    const started = Date.now();
    const outcome = await this.read(p.url, priority);
    const result = await this.save(p, outcome);
    await this.db.insert(scrapeAttempts).values({
      productId: p.id,
      store: p.store,
      outcome: result,
      durationMs: Date.now() - started,
      error: outcome.kind === "blocked" || outcome.kind === "failed" ? outcome.reason.slice(0, 300) : null,
      at: this.now(),
    });
  }

  private async read(url: string, priority: Priority): Promise<Outcome> {
    if (!adapterFor(url)) return { kind: "failed", reason: "magazin fără scraper încă", permanent: true };
    try {
      const r = await scrapeProduct(this.fetcher, url, { priority });
      return r.ok ? { kind: "ok", scraped: r.product } : { kind: "gone" };
    } catch (e) {
      if (e instanceof BlockedError) return { kind: "blocked", until: new Date(e.until), reason: e.reason };
      // robots.txt n-a putut fi citit: magazinul nu răspunde acum, nu ne interzice pagina.
      if (e instanceof DisallowedError && e.unreadable) {
        return { kind: "blocked", until: new Date(this.now().getTime() + RECHECK.blocked), reason: e.message };
      }
      if (e instanceof DisallowedError) return { kind: "failed", reason: "robots.txt nu permite pagina", permanent: true };
      const msg = e instanceof Error ? e.message : String(e);
      if (e instanceof Error && e.name === "ParseError") return { kind: "failed", reason: msg, permanent: false };
      // Timeout, conexiune refuzată: pentru utilizator e tot „magazinul nu răspunde”.
      return { kind: "blocked", until: new Date(this.now().getTime() + RECHECK.blocked), reason: msg };
    }
  }

  private async save(p: ProductRow, o: Outcome): Promise<typeof scrapeAttempts.$inferInsert.outcome> {
    const now = this.now();
    const later = (ms: number) => new Date(now.getTime() + ms);
    const set = (values: Partial<typeof products.$inferInsert>) => this.db.update(products).set(values).where(eq(products.id, p.id));

    if (o.kind === "blocked") {
      this.log(`blocat: ${p.url} (${o.reason}); reîncercăm la ${o.until.toISOString()}`);
      await set({ state: "blocked", nextCheckAt: o.until, lastError: o.reason });
      return "blocked";
    }
    if (o.kind === "failed") {
      const failures = p.failures + 1;
      const wait = o.permanent ? RECHECK.gone : RECHECK.failed[Math.min(failures, RECHECK.failed.length) - 1]!;
      this.log(`nu s-a putut citi (${failures} la rând): ${p.url} (${o.reason})`);
      await set({ state: "failed", failures, lastCheckedAt: now, nextCheckAt: later(wait), lastError: o.reason });
      return "failed";
    }
    if (o.kind === "gone") {
      const misses = p.misses + 1;
      // Un link care n-a mers niciodată nu are o stare de păstrat: îl arătăm direct ca scos de pe site.
      if (misses >= RECHECK.missesForGone || !p.lastCheckedAt) {
        await set({ state: "gone", misses, lastCheckedAt: now, nextCheckAt: later(RECHECK.gone), lastError: null });
      } else {
        // Un 404 izolat poate fi o eroare a magazinului: produsul își păstrează starea până la confirmare.
        await set({ state: p.state === "fetching" ? "queued" : p.state, misses, nextCheckAt: later(RECHECK.missed[misses - 1]!), lastError: "404" });
      }
      return "gone";
    }

    const s = o.scraped;
    const sold = s.inStock !== false;
    const price = sold ? s.priceBani : null;

    // Un salt mare de preț e mai des o eroare de citire decât o reducere: îl confirmăm înainte de a-l salva.
    if (price != null && p.suspectPriceBani !== price) {
      const [last] = await this.db
        .select({ priceBani: pricePoints.priceBani })
        .from(pricePoints)
        .where(and(eq(pricePoints.productId, p.id), isNotNull(pricePoints.priceBani)))
        .orderBy(desc(pricePoints.day))
        .limit(1);
      const previous = last?.priceBani;
      if (previous && Math.abs(price - previous) / previous > RECHECK.suspectJump) {
        this.log(`preț suspect: ${p.url} (${previous} → ${price}); verificăm din nou peste 15 minute`);
        await set({ state: p.state === "fetching" ? "done" : p.state, suspectPriceBani: price, nextCheckAt: later(RECHECK.suspect) });
        return "suspect";
      }
    }

    const point = {
      priceBani: price,
      listPriceBani: sold && STORE_DATA[p.store].listPrice && s.listPriceBani != null && s.listPriceBani > s.priceBani ? s.listPriceBani : null,
      inStock: s.inStock,
    };
    // Starea de la citirea dinainte (poate fi chiar de azi), ca alertele să sune doar la o schimbare.
    const [before] = await this.db
      .select({ priceBani: pricePoints.priceBani, inStock: pricePoints.inStock })
      .from(pricePoints)
      .where(eq(pricePoints.productId, p.id))
      .orderBy(desc(pricePoints.day))
      .limit(1);
    await this.db
      .insert(pricePoints)
      .values({ productId: p.id, day: todayRo(now), ...point })
      .onConflictDoUpdate({ target: [pricePoints.productId, pricePoints.day], set: point });
    const variants: ProductVariant[] = s.variants.map((v) => ({ label: v.label, url: v.url ?? p.url, priceBani: v.priceBani, inStock: v.inStock }));
    const interval = (await this.isBusy(p, now)) ? RECHECK.busy : RECHECK.ok;
    await set({
      title: s.title || p.title,
      imageUrl: s.imageUrl ?? p.imageUrl,
      variant: p.variant ?? formatVariant(s.variant),
      // La magazinele cu stări (Flip) contează și una singură: pagina fără stare nu se urmărește.
      variants: variants.length > (hasGrades(p.store) ? 0 : 1) ? variants : null,
      condition: s.condition ?? null,
      soldOutPriceBani: !sold && !s.otherVariantPrice && s.priceBani > 0 ? s.priceBani : null,
      state: "done",
      failures: 0,
      misses: 0,
      suspectPriceBani: null,
      lastCheckedAt: now,
      nextCheckAt: later(interval + Math.floor(this.random() * interval * RECHECK.jitter)),
      lastError: null,
    });
    if (before) {
      const n = await queueAlerts(this.db, p.id, before, point, now);
      if (n) this.log(`${n} alert${n === 1 ? "ă" : "e"} de trimis: ${p.url}`);
    }
    return "ok";
  }

  /** Urmărit de mulți sau cu prețul schimbat în ultima săptămână: îl citim mai des. */
  private async isBusy(p: ProductRow, now: Date): Promise<boolean> {
    const [watchers] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(userProducts)
      .where(eq(userProducts.productId, p.id));
    if ((watchers?.n ?? 0) >= RECHECK.busyWatchers) return true;
    const [prices] = await this.db
      .select({ n: sql<number>`count(distinct ${pricePoints.priceBani})::int` })
      .from(pricePoints)
      .where(and(eq(pricePoints.productId, p.id), gte(pricePoints.day, addDays(todayRo(now), -7)), isNotNull(pricePoints.priceBani)));
    return (prices?.n ?? 0) > 1;
  }
}
