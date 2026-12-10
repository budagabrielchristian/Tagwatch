import {
  BlockedError,
  parseRobots,
  parseSitemapEntriesAsync,
  PoliteFetcher,
  STORE_ORIGIN,
  STORES,
  type StoreAdapter,
} from "@tagwatch/scraper";
import { parseProductUrl, titleFromUrl, type StoreCode } from "@tagwatch/shared";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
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
  /**
   * Rânduri scrise odată. Indexul de trigrame face scrierea scumpă, iar baza locală (PGlite) răspunde la o cerere
   * pe rând: loturile mici, cu o pauză între ele, lasă paginile site-ului să treacă printre ele.
   */
  batch: 100,
  pauseMs: 30,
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
  private chain: Promise<void> = Promise.resolve();
  private readonly queued = new Map<string, Promise<void>>();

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
    for (const a of chosen) void this.enqueue(a);
    return chosen.map((a) => a.id);
  }

  /**
   * Magazinele se reindexează unul câte unul. Baza locală și citirea sitemap-urilor rulează în același fir cu
   * serverul; mai multe deodată l-ar ține ocupat secunde întregi. Un magazin deja la rând nu se adaugă a doua oară.
   */
  private enqueue(adapter: StoreAdapter): Promise<void> {
    const pending = this.queued.get(adapter.id);
    if (pending) return pending;
    const job = this.chain
      .then(() => this.indexStore(adapter))
      .then(
        () => undefined,
        (e) => this.log(`catalog ${adapter.name}: ${e instanceof Error ? e.message : String(e)}`),
      )
      .finally(() => this.queued.delete(adapter.id));
    this.queued.set(adapter.id, job);
    this.chain = job;
    return job;
  }

  /** Reindexează magazinele scadente, unul după altul. */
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
      await Promise.all(due.map((a) => this.enqueue(a)));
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
        return await this.fetcher.get(url, { partialBytes: CATALOG.maxSitemapBytes, timeoutMs: CATALOG.sitemapTimeoutMs, lane: "bulk" });
      } catch (e) {
        if (e instanceof BlockedError || (e instanceof Error && e.name === "DisallowedError")) throw e;
        this.log(`catalog: ${url} n-a mers (${e instanceof Error ? e.message : String(e)})${attempt ? "" : ", reîncerc"}`);
      }
    }
    return null;
  }

  /** Amprentele rândurilor existente ale unui magazin, citite în pagini, ca baza să nu stea ocupată mult odată. */
  private async knownItems(store: StoreCode): Promise<Map<string, number>> {
    const known = new Map<string, number>();
    let after = "";
    for (;;) {
      const page = await this.db
        .select({ id: catalogItems.externalId, url: catalogItems.url, title: catalogItems.title, imageUrl: catalogItems.imageUrl })
        .from(catalogItems)
        .where(and(eq(catalogItems.store, store), gt(catalogItems.externalId, after)))
        .orderBy(asc(catalogItems.externalId))
        .limit(2_000);
      for (const r of page) known.set(r.id, fingerprint(r.url, r.title, r.imageUrl));
      if (page.length < 2_000) return known;
      after = page.at(-1)!.id;
      await sleep(CATALOG.pauseMs);
    }
  }

  /** Citește sitemap-urile unui magazin și actualizează catalogul lui. Întoarce câte produse a găsit. */
  async indexStore(adapter: StoreAdapter): Promise<number> {
    const store = adapter.id as StoreCode;
    const started = this.now();
    const seen = new Set<string>();
    let pending: (typeof catalogItems.$inferInsert)[] = [];
    let error: string | null = null;

    // Ce e deja în catalog (ID → amprenta link/nume/poză): rândurile neschimbate nu le mai rescriem.
    const known = await this.knownItems(store);

    const flush = async () => {
      if (!pending.length) return;
      const rows = pending;
      pending = [];
      await sleep(CATALOG.pauseMs);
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
      const robots = await this.fetcher.get(`${origin}/robots.txt`, { lane: "bulk" });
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
        const map = await parseSitemapEntriesAsync(page.html);
        queue.push(...map.sitemaps);
        for (const [i, entry] of map.entries.entries()) {
          if (i % 500 === 499) await sleep(0);
          if (!adapter.productId(entry.url)) continue;
          const parsed = parseProductUrl(entry.url);
          if (!parsed || parsed.store !== store || seen.has(parsed.externalId)) continue;
          const title = entry.title ?? titleFromUrl(entry.url, 200);
          if (!title) continue;
          seen.add(parsed.externalId);
          if (known.get(parsed.externalId) === fingerprint(parsed.canonicalUrl, title, entry.imageUrl)) continue;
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
      const gone = [...known.keys()].filter((id) => !seen.has(id));
      for (let i = 0; i < gone.length; i += CATALOG.batch) {
        await sleep(CATALOG.pauseMs);
        await this.db
          .delete(catalogItems)
          .where(and(eq(catalogItems.store, store), inArray(catalogItems.externalId, gone.slice(i, i + CATALOG.batch))));
      }
    }
    await this.db
      .insert(catalogRuns)
      .values({ store, finishedAt: this.now(), items: seen.size, error })
      .onConflictDoUpdate({ target: catalogRuns.store, set: { finishedAt: this.now(), items: seen.size, error } });
    this.log(`catalog ${adapter.name}: ${seen.size} produse${error ? ` (${error})` : ""}`);
    return seen.size;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** O amprentă scurtă (FNV-1a, 32 de biți) a ce păstrăm despre un produs; ține puțin în memorie pentru sute de mii. */
function fingerprint(url: string, title: string, imageUrl: string | null | undefined): number {
  const text = `${url}\n${title}\n${imageUrl ?? ""}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
