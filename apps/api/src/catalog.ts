import {
  BlockedError,
  parseRobots,
  parseSitemapEntries,
  PoliteFetcher,
  STORE_ORIGIN,
  STORES,
  type StoreAdapter,
} from "@tagwatch/scraper";
import { parseProductUrl, titleFromUrl, type StoreCode } from "@tagwatch/shared";
import { and, eq, lt, sql } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { catalogItems, catalogRuns } from "./db/schema.ts";
import { DAY, HOUR } from "./time.ts";

/** Litere mici, fără diacritice: aceeași formă ca termenii căutați. */
export const foldText = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

/** Cuvintele unui text: fără diacritice, doar litere și cifre („Căști (PS5)” → „casti”, „ps5”). */
export const searchWords = (s: string) => foldText(s).split(/[^a-z0-9]+/).filter(Boolean);

/** Textul păstrat pentru căutare: „ casti ps5”. Spațiul de la început face ca „% ps5%” să prindă începutul unui cuvânt. */
export const searchText = (s: string) => ` ${searchWords(s).join(" ")}`;

export const CATALOG = {
  /** Cât de des recitim sitemap-urile unui magazin. */
  refresh: 7 * DAY,
  /** După o încercare eșuată (magazin blocat, sitemap lipsă), reîncercăm mai devreme. */
  retry: 12 * HOUR,
  /** Cât de des ne uităm dacă vreun magazin e scadent. */
  checkEvery: HOUR,
  /** Cel mult atâtea fișiere sitemap pe magazin la o trecere (la ≥5 s între cereri: câteva minute). */
  maxSitemaps: 80,
  /** Cât citim dintr-un sitemap; restul se pierde (rar: sitemap-urile au de obicei sub 10 MB). */
  maxSitemapBytes: 30 * 1024 * 1024,
  batch: 500,
  /** Un sitemap de zeci de MB poate dura peste limita de 20 s a unei pagini. */
  sitemapTimeoutMs: 3 * 60_000,
};

/** Sitemap-uri care nu au produse: nu le cerem degeaba. */
const NOT_PRODUCTS = /(image|blog|post|article|categor|brand|cms|tag|author|news|stire)/i;
const PRODUCT_HINT = /product|produs/i;
const fileName = (url: string) => url.split("?")[0]!.split("/").pop()!.replace(/sitemap/gi, "");

/** itGalaxy ne blochează; restul magazinelor cu parser intră în catalog. */
const catalogStores = () => STORES.filter((a) => a.id !== "itgalaxy");

export interface CatalogOptions {
  log?: (msg: string) => void;
  now?: () => Date;
}

/**
 * Catalogul pentru căutare: citește sitemap-urile magazinelor (doar fișierele declarate în robots.txt) și păstrează
 * link, ID și nume pentru fiecare produs. Fără prețuri: ar însemna să citim zeci de mii de pagini pe zi, ceea ce nu
 * vrem (ritmul politicos și dreptul asupra bazelor de date, vezi docs/surse-scraping.md). Prețul se citește când cineva
 * urmărește produsul.
 */
export class CatalogIndexer {
  private readonly log: (msg: string) => void;
  private readonly now: () => Date;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly db: Db,
    private readonly fetcher: PoliteFetcher,
    opts: CatalogOptions = {},
  ) {
    this.log = opts.log ?? (() => {});
    this.now = opts.now ?? (() => new Date());
  }

  start() {
    void this.refreshDue();
    this.timer = setInterval(() => void this.refreshDue(), CATALOG.checkEvery);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Reindexează acum magazinele cerute (toate, fără listă), oricând au fost citite ultima dată. Nu așteaptă. */
  refreshNow(stores?: string[]) {
    const chosen = catalogStores().filter((a) => !stores?.length || stores.includes(a.id));
    void Promise.all(chosen.map((a) => this.indexStore(a)));
    return chosen.map((a) => a.id);
  }

  /** Reindexează magazinele scadente, în paralel (fetcher-ul ține ritmul pe fiecare magazin). */
  async refreshDue() {
    if (this.running) return;
    this.running = true;
    try {
      const runs = await this.db.select().from(catalogRuns);
      const due = catalogStores().filter((a) => {
        const run = runs.find((r) => r.store === a.id);
        if (!run) return true;
        const wait = run.error ? CATALOG.retry : CATALOG.refresh;
        return this.now().getTime() - run.finishedAt.getTime() >= wait;
      });
      await Promise.all(due.map((a) => this.indexStore(a)));
    } finally {
      this.running = false;
    }
  }

  /**
   * Un sitemap, cu o reîncercare la o eroare de rețea (conexiune închisă, timeout); null dacă nici a doua oară nu merge.
   * O blocare nu se reîncearcă: oprește trecerea, iar magazinul intră în pauză.
   */
  private async readSitemap(url: string) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await this.fetcher.get(url, { partialBytes: CATALOG.maxSitemapBytes, timeoutMs: CATALOG.sitemapTimeoutMs });
      } catch (e) {
        if (e instanceof BlockedError || (e instanceof Error && e.name === "DisallowedError")) throw e;
        this.log(`catalog: ${url} n-a mers (${e instanceof Error ? e.message : String(e)})${attempt ? "" : ", reîncerc"}`);
      }
    }
    return null;
  }

  /** Citește sitemap-urile unui magazin și actualizează catalogul lui. Întoarce câte produse a găsit. */
  async indexStore(adapter: StoreAdapter): Promise<number> {
    const store = adapter.id as StoreCode;
    const started = this.now();
    const seen = new Set<string>();
    let pending: (typeof catalogItems.$inferInsert)[] = [];
    let error: string | null = null;

    const flush = async () => {
      if (!pending.length) return;
      const rows = pending;
      pending = [];
      await this.db
        .insert(catalogItems)
        .values(rows)
        .onConflictDoUpdate({
          target: [catalogItems.store, catalogItems.externalId],
          set: {
            url: sql`excluded.url`,
            title: sql`excluded.title`,
            imageUrl: sql`excluded.image_url`,
            search: sql`excluded.search`,
            seenAt: sql`excluded.seen_at`,
          },
        });
    };

    try {
      const origin = STORE_ORIGIN[adapter.id];
      const robots = await this.fetcher.get(`${origin}/robots.txt`);
      const queue = robots.status === 200 ? parseRobots(robots.html, "TagwatchBot").sitemaps : [];
      if (!queue.length) queue.push(`${origin}/sitemap.xml`);
      const visited = new Set<string>();
      let read = 0;
      let failedSitemaps = 0;

      while (queue.length && read < CATALOG.maxSitemaps) {
        // Sitemap-urile de produse primele; arhivele .gz și cele de imagini, articole sau categorii le sărim.
        queue.sort((a, b) => Number(PRODUCT_HINT.test(fileName(b))) - Number(PRODUCT_HINT.test(fileName(a))));
        const next = queue.shift()!;
        if (visited.has(next) || next.endsWith(".gz") || NOT_PRODUCTS.test(fileName(next))) continue;
        visited.add(next);
        read++;
        const page = await this.readSitemap(next);
        if (!page) {
          failedSitemaps++;
          continue;
        }
        if (page.status !== 200) continue;
        const map = parseSitemapEntries(page.html);
        queue.push(...map.sitemaps);
        for (const entry of map.entries) {
          if (!adapter.productId(entry.url)) continue;
          const parsed = parseProductUrl(entry.url);
          if (!parsed || parsed.store !== store || seen.has(parsed.externalId)) continue;
          const title = entry.title ?? titleFromUrl(entry.url, 200);
          if (!title) continue;
          seen.add(parsed.externalId);
          pending.push({
            store,
            externalId: parsed.externalId,
            url: parsed.canonicalUrl,
            title,
            imageUrl: entry.imageUrl,
            search: searchText(title),
            seenAt: started,
          });
          if (pending.length >= CATALOG.batch) await flush();
        }
      }
      await flush();
      // Ce am găsit rămâne; dar fără o trecere completă nu scoatem nimic din catalog și reîncercăm mai devreme.
      if (failedSitemaps) error = `${failedSitemaps} sitemap-uri n-au putut fi citite`;
      else if (!seen.size) error = "n-am găsit produse în sitemap";
    } catch (e) {
      error = e instanceof BlockedError ? `blocat: ${e.reason}` : e instanceof Error ? e.message : String(e);
      await flush().catch(() => {});
    }

    // Produsele care nu mai apar în sitemap ies din catalog, dar doar după o trecere completă, fără erori.
    if (!error && seen.size) {
      await this.db.delete(catalogItems).where(and(eq(catalogItems.store, store), lt(catalogItems.seenAt, started)));
    }
    await this.db
      .insert(catalogRuns)
      .values({ store, finishedAt: this.now(), items: seen.size, error })
      .onConflictDoUpdate({ target: catalogRuns.store, set: { finishedAt: this.now(), items: seen.size, error } });
    this.log(`catalog ${adapter.name}: ${seen.size} produse${error ? ` (${error})` : ""}`);
    return seen.size;
  }
}
