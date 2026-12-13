import {
  BlockedError,
  parseRobots,
  parseSitemapEntriesAsync,
  PoliteFetcher,
  STORE_ORIGIN,
  STORES,
  type StoreAdapter,
} from "@tagwatch/scraper";
import { losesLetters, parseProductUrl, repairTitle, titleFromUrl, type StoreCode } from "@tagwatch/shared";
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
const NOT_PRODUCTS = /(blog|post|article|categor|brand|cms|tag|author|news|stire)/i;
/** Sitemap-urile de poze: citite la urmă și doar dacă unor produse le lipsește poza (Bonami, Teilor, DAAR). */
const IMAGE_SITEMAP = /image/i;
const PRODUCT_HINT = /product|produs/i;
const fileName = (url: string) => url.split("?")[0]!.split("/").pop()!.replace(/sitemap/gi, "");

/**
 * itGalaxy ne blochează, iar sitemap-urile Motivi n-au paginile în română (le-am citi degeaba); restul magazinelor
 * cu parser intră în catalog.
 */
const NOT_IN_CATALOG = new Set(["itgalaxy", "motivi"]);
const catalogStores = () => STORES.filter((a) => !NOT_IN_CATALOG.has(a.id));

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
  /** Magazinele la rând, în ordine, fiecare cu promisiunea care se împlinește când e gata. */
  private readonly queue: { adapter: StoreAdapter; done: Promise<void>; resolve: () => void }[] = [];
  private readonly queued = new Map<string, Promise<void>>();
  private draining = false;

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
    // Cererea de mână trece înaintea reîmprospătărilor automate care așteaptă (nu întrerupe magazinul în lucru).
    for (const a of [...chosen].reverse()) void this.enqueue(a, true);
    return chosen.map((a) => a.id);
  }

  /**
   * Magazinele se reindexează unul câte unul. Baza locală și citirea sitemap-urilor rulează în același fir cu
   * serverul; mai multe deodată l-ar ține ocupat secunde întregi. Un magazin deja la rând nu se adaugă a doua oară.
   */
  private enqueue(adapter: StoreAdapter, first = false): Promise<void> {
    const at = this.queue.findIndex((q) => q.adapter.id === adapter.id);
    if (at >= 0 && first) this.queue.unshift(...this.queue.splice(at, 1));
    const pending = this.queued.get(adapter.id);
    if (pending) return pending;
    let resolve!: () => void;
    const done = new Promise<void>((r) => (resolve = r));
    const job = { adapter, done, resolve };
    if (first) this.queue.unshift(job);
    else this.queue.push(job);
    this.queued.set(adapter.id, done);
    void this.drain();
    return done;
  }

  private async drain() {
    if (this.draining) return;
    this.draining = true;
    try {
      for (let job = this.queue.shift(); job; job = this.queue.shift()) {
        try {
          await this.indexStore(job.adapter);
        } catch (e) {
          this.log(`catalog ${job.adapter.name}: ${e instanceof Error ? e.message : String(e)}`);
        }
        this.queued.delete(job.adapter.id);
        job.resolve();
      }
    } finally {
      this.draining = false;
    }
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
  private async knownItems(store: StoreCode): Promise<KnownRows> {
    const known = new KnownRows();
    let after = "";
    for (;;) {
      const page = await this.db
        .select({ id: catalogItems.externalId, url: catalogItems.url, title: catalogItems.title, imageUrl: catalogItems.imageUrl })
        .from(catalogItems)
        .where(and(eq(catalogItems.store, store), gt(catalogItems.externalId, after)))
        .orderBy(asc(catalogItems.externalId))
        .limit(2_000);
      for (const r of page) known.add(r.id, hash(r.url), hash(r.title), r.imageUrl ? hash(r.imageUrl) : 0);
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
    /** Rânduri existente de actualizat pe loc: doar ce s-a schimbat; o poză sau un nume bun nu se șterg. */
    let changes: { id: string; url?: string; title?: string; imageUrl?: string }[] = [];
    /** Produsele văzute fără poză, nici în catalog, nici în sitemap: le căutăm în sitemap-urile de poze. */
    const imageless = new Set<string>();
    let error: string | null = null;

    // Ce e deja în catalog (ID → amprenta link/nume/poză): rândurile neschimbate nu le mai rescriem.
    const known = await this.knownItems(store);

    const flushChanges = async () => {
      const rows = changes;
      changes = [];
      for (const c of rows) {
        await this.db
          .update(catalogItems)
          .set({
            ...(c.url ? { url: c.url } : {}),
            ...(c.title ? { title: c.title, search: searchText(c.title) } : {}),
            ...(c.imageUrl ? { imageUrl: c.imageUrl } : {}),
            seenAt: started,
          })
          .where(and(eq(catalogItems.store, store), eq(catalogItems.externalId, c.id)));
      }
    };

    // Întâi rândurile noi, apoi modificările: o poză din sitemap-ul de poze poate fi pentru un rând încă nescris.
    const flush = async () => {
      await flushNew();
      if (changes.length) await flushChanges();
    };

    const flushNew = async () => {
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
        // Sitemap-urile de produse primele, cele de poze la urmă; articolele și categoriile le sărim. Arhivele .gz le
        // dezarhivează fetcher-ul.
        const rank = (u: string) => (IMAGE_SITEMAP.test(fileName(u)) ? 2 : PRODUCT_HINT.test(fileName(u)) ? 0 : 1);
        queue.sort((a, b) => rank(a) - rank(b));
        const next = queue.shift()!;
        if (visited.has(next) || NOT_PRODUCTS.test(fileName(next))) continue;
        if (IMAGE_SITEMAP.test(fileName(next)) && !imageless.size) continue;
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
          if (!parsed || parsed.store !== store) continue;
          const id = parsed.externalId;
          if (seen.has(id)) {
            // Văzut deja fără poză: sitemap-ul de poze i-o dă, împreună cu numele adevărat (`image:caption`).
            if (entry.imageUrl && imageless.delete(id)) {
              changes.push({ id, imageUrl: entry.imageUrl, title: entry.title ?? undefined });
              if (changes.length >= CATALOG.batch) await flush();
            }
            continue;
          }
          const existing = known.get(id);
          const rawTitle = entry.title ? null : titleFromUrl(entry.url, 200);
          const linkTitle = rawTitle && repairTitle(store, rawTitle);
          // Un produs nou fără nume (nici în sitemap, nici în link, ex. doar un cod) nu intră în catalog.
          if (!existing && !entry.title && !linkTitle) continue;
          seen.add(id);
          if (!entry.imageUrl && !existing?.image) imageless.add(id);
          if (!existing) {
            const title = (entry.title ?? linkTitle)!;
            pending.push({
              store,
              externalId: id,
              url: parsed.canonicalUrl,
              title,
              imageUrl: entry.imageUrl,
              search: searchText(title),
              seenAt: started,
            });
          } else {
            // Un nume făcut din link nu înlocuiește unul mai bun salvat; o poză lipsă nu o șterge pe cea salvată.
            // Excepție: linkul s-a schimbat (alt slug), deci și numele făcut din el.
            const urlChanged = hash(parsed.canonicalUrl) !== existing.url;
            // La Ozone și Carrefour numele vin doar din link: se rescriu când învățăm să reparăm alte cuvinte.
            const title = entry.title ?? (urlChanged || losesLetters(store) ? linkTitle : null);
            const change = {
              id,
              url: urlChanged ? parsed.canonicalUrl : undefined,
              title: title && hash(title) !== existing.title ? title : undefined,
              imageUrl: entry.imageUrl && hash(entry.imageUrl) !== existing.image ? entry.imageUrl : undefined,
            };
            if (change.url || change.title || change.imageUrl) changes.push(change);
            if (changes.length >= CATALOG.batch) await flush();
          }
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
      const gone = [...known.ids()].filter((id) => !seen.has(id));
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

/** Amprentele unui rând din catalog: link, nume și poză (0 = fără poză), fiecare separat. */
interface Known {
  url: number;
  title: number;
  image: number;
}

/**
 * Amprentele rândurilor unui magazin, ținute compact: un index pe ID și trei șiruri de numere de 32 de biți.
 * Elefant are peste un milion de rânduri; câte un obiect pe rând ar costa de câteva ori mai multă memorie.
 */
class KnownRows {
  private index = new Map<string, number>();
  private data = new Uint32Array(3 * 1024);

  add(id: string, url: number, title: number, image: number) {
    const i = this.index.size;
    if (3 * i + 3 > this.data.length) {
      const bigger = new Uint32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    this.data.set([url, title, image], 3 * i);
    this.index.set(id, i);
  }

  get(id: string): Known | undefined {
    const i = this.index.get(id);
    if (i === undefined) return undefined;
    return { url: this.data[3 * i]!, title: this.data[3 * i + 1]!, image: this.data[3 * i + 2]! };
  }

  ids() {
    return this.index.keys();
  }
}

/** O amprentă scurtă (FNV-1a, 32 de biți): ține puțin în memorie pentru sute de mii de rânduri. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) || 1;
}
