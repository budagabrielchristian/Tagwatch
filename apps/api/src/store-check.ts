import { BlockedError, DisallowedError, PoliteFetcher, scrapeProduct, STORES } from "@tagwatch/scraper";
import { STORE_DATA, StoreCode } from "@tagwatch/shared";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { catalogItems, products, storeChecks, type StoreCheckStatus } from "./db/schema.ts";
import type { Mailer } from "./mailer.ts";
import { DAY, HOUR } from "./time.ts";

export const STORE_CHECK = {
  /** Câte produse verificăm la fiecare magazin. */
  samples: 3,
  /** Câte pagini citim cel mult într-o verificare, cu tot cu cele scoase de pe site. */
  maxReads: 6,
  every: DAY,
  /** Cât de des ne uităm dacă a venit vremea vreunui magazin. */
  checkEvery: HOUR,
};

/** Magazinele cu scraper care sunt și în aplicație (itgalaxy are scraper, dar e oprit). */
const checkedStores = () =>
  STORES.flatMap((a) => {
    const code = StoreCode.safeParse(a.id);
    return code.success ? [code.data] : [];
  });

export interface StoreCheckOptions {
  mailer: Mailer;
  /** Adresa alertelor; fără ea, doar în jurnal. */
  alertEmail?: string;
  log?: (msg: string) => void;
  now?: () => Date;
}

export interface StoreCheckResult {
  store: StoreCode;
  status: StoreCheckStatus;
  problems: string[];
}

/**
 * Verificarea zilnică a magazinelor: câte trei produse cunoscute din fiecare, citite pe banda lentă a fetcher-ului.
 * Un magazin care își schimbă pagina se vede aici înainte să-l vadă utilizatorii (prețul nu se mai găsește, poza sau
 * stocul dispar). Prețurile citite nu se salvează: verificăm doar că scraper-ul încă merge.
 * Ne scrie (ALERT_EMAIL) doar când starea unui magazin se schimbă, nu în fiecare zi.
 */
export class StoreChecker {
  private readonly log: (msg: string) => void;
  private readonly now: () => Date;
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<void> | null = null;

  constructor(
    private readonly db: Db,
    private readonly fetcher: PoliteFetcher,
    private readonly opts: StoreCheckOptions,
  ) {
    this.log = opts.log ?? (() => {});
    this.now = opts.now ?? (() => new Date());
  }

  start() {
    void this.checkDue();
    this.timer = setInterval(() => void this.checkDue(), STORE_CHECK.checkEvery);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Verifică acum magazinele cerute (toate, fără listă). Nu așteaptă. */
  checkNow(stores?: string[]) {
    const chosen = checkedStores().filter((s) => !stores?.length || stores.includes(s));
    void this.queue(chosen);
    return chosen;
  }

  /** Magazinele a căror verificare e mai veche de o zi, unul câte unul. */
  private async checkDue() {
    const rows = await this.db.select({ store: storeChecks.store, at: storeChecks.checkedAt }).from(storeChecks);
    const due = checkedStores().filter((s) => {
      const at = rows.find((r) => r.store === s)?.at;
      return !at || this.now().getTime() - at.getTime() >= STORE_CHECK.every;
    });
    if (due.length) await this.queue(due);
  }

  private queue(stores: StoreCode[]): Promise<void> {
    const prev = this.running ?? Promise.resolve();
    const next = prev.then(async () => {
      for (const s of stores) {
        try {
          await this.check(s);
        } catch (e) {
          this.log(`verificarea ${s} a eșuat: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    });
    this.running = next;
    return next;
  }

  /** Așteaptă verificările pornite (pentru teste și oprire). */
  async settle() {
    while (this.running) {
      const r = this.running;
      await r;
      if (this.running === r) this.running = null;
    }
  }

  async check(store: StoreCode): Promise<StoreCheckResult> {
    const [row] = await this.db.select().from(storeChecks).where(eq(storeChecks.store, store));
    // Produsele de ieri sunt de încredere doar dacă ieri totul a mers; altfel pot fi chiar cele fără preț.
    const { candidates, known } = await this.candidates(store, row?.urls ?? [], row?.status === "ok");
    const urls: string[] = [];
    const problems: string[] = [];
    /** Produse noi, din catalog, care nu s-au putut citi: de obicei unele care nu se mai vând (fără preț în pagină). */
    const skipped: string[] = [];
    const read: { image: boolean; stock: boolean }[] = [];
    let blocked: string | null = null;

    for (const url of candidates.slice(0, STORE_CHECK.maxReads)) {
      if (urls.length >= STORE_CHECK.samples || blocked) break;
      try {
        const r = await scrapeProduct(this.fetcher, url, { lane: "bulk" });
        // Scos de pe site: îl înlocuim cu următorul, nu e o problemă a scraper-ului.
        if (!r.ok) continue;
        urls.push(url);
        read.push({ image: !!r.product.imageUrl, stock: r.product.inStock !== null || !!r.product.stockStated });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (e instanceof BlockedError) blocked = e.reason;
        // robots.txt de negăsit (fără net, timeout): magazinul nu răspunde acum, nu și-a schimbat regulile.
        else if (e instanceof DisallowedError && e.unreadable) blocked = "nu am putut citi robots.txt";
        else if (e instanceof DisallowedError) problems.push(`robots.txt nu mai permite ${url}`);
        else if (e instanceof Error && e.name === "ParseError") {
          // Problemă e doar la un produs care a mers înainte; unul nou din catalog îl înlocuim cu următorul.
          if (known.has(url)) {
            urls.push(url);
            problems.push(`${url}: ${msg}`);
          } else skipped.push(`${url}: ${msg}`);
        } else blocked = msg; // timeout, conexiune refuzată: magazinul nu răspunde
      }
    }

    // Niciun produs n-a mers, nici măcar unul nou: așa arată o pagină schimbată la un magazin încă neverificat.
    if (!read.length && !problems.length && !blocked && skipped.length) problems.push(...skipped);
    if (read.length) {
      if (STORE_DATA[store].stock && read.every((r) => !r.stock)) problems.push("nu mai găsim stocul în pagină");
      if (row?.hadImage && read.every((r) => !r.image)) problems.push("nu mai găsim poza în pagină");
    }
    const status: StoreCheckStatus = problems.length ? "changed" : blocked ? "blocked" : read.length ? "ok" : "empty";
    if (blocked) problems.push(`blocat: ${blocked}`);

    const now = this.now();
    const values = {
      store,
      // Cât e blocat, păstrăm produsele de ieri: n-am aflat nimic nou despre ele.
      urls: urls.length ? urls : (row?.urls ?? []),
      status,
      problems,
      hadImage: status === "ok" ? read.some((r) => r.image) : (row?.hadImage ?? false),
      checkedAt: now,
      since: row && row.status === status ? row.since : now,
    };
    await this.db.insert(storeChecks).values(values).onConflictDoUpdate({ target: storeChecks.store, set: values });
    this.log(`${store}: ${status}${problems.length ? ` (${problems.join("; ")})` : ""}`);
    if (row?.status !== status) await this.alert(store, row?.status ?? null, status, problems);
    return { store, status, problems };
  }

  /**
   * Produsele de ieri, apoi cele citite cu bine de curând, apoi din catalog. „Cunoscute” sunt primele două: știm că
   * pagina lor avea preț.
   */
  private async candidates(
    store: StoreCode,
    kept: string[],
    keptWorked: boolean,
  ): Promise<{ candidates: string[]; known: Set<string> }> {
    const tracked = await this.db
      .select({ url: products.url })
      .from(products)
      .where(and(eq(products.store, store), eq(products.state, "done")))
      .orderBy(desc(products.lastCheckedAt))
      .limit(STORE_CHECK.maxReads);
    const catalog = await this.db
      .select({ url: catalogItems.url })
      .from(catalogItems)
      .where(eq(catalogItems.store, store))
      .orderBy(desc(catalogItems.seenAt))
      .limit(STORE_CHECK.maxReads);
    const known = new Set([...(keptWorked ? kept : []), ...tracked.map((t) => t.url)]);
    return { candidates: [...new Set([...kept, ...known, ...catalog.map((c) => c.url)])], known };
  }

  private async alert(store: StoreCode, before: StoreCheckStatus | null, now: StoreCheckStatus, problems: string[]) {
    // Prima verificare reușită, sau încă fără produse: nimic de spus.
    if ((before === null || before === "empty") && (now === "ok" || now === "empty")) return;
    const subject =
      now === "changed"
        ? `Tagwatch: ${store} și-a schimbat pagina`
        : now === "blocked"
          ? `Tagwatch: ${store} ne blochează`
          : now === "ok"
            ? `Tagwatch: ${store} merge din nou`
            : `Tagwatch: ${store} nu mai are produse de verificat`;
    const text = [
      `Verificarea zilnică a magazinului ${store}: ${before ?? "prima verificare"} → ${now}.`,
      ...problems.map((p) => `- ${p}`),
      "",
      "Starea tuturor magazinelor: GET /api/stores/health.",
    ].join("\n");
    this.log(`alertă: ${subject}`);
    if (this.opts.alertEmail) await this.opts.mailer.send(this.opts.alertEmail, subject, text);
  }
}
