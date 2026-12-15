import { constants, createGunzip } from "node:zlib";
import { ALLOW_ALL, DENY_ALL, parseRobots, type Robots } from "./robots.ts";

/**
 * Cererile scraper-ului, cu regulile din docs/surse-scraping.md:
 * - respectă robots.txt (și Crawl-delay), verificat la fiecare redirect;
 * - o singură cerere odată pe magazin, cu pauză între ele;
 * - la 429, la o pagină de verificare (Cloudflare, CAPTCHA) sau la 403 se oprește pe acel magazin
 *   și reîncearcă mult mai târziu. Nu încearcă niciodată să treacă de verificare.
 */

/** Cât text lăsăm să iasă dintr-o arhivă .gz, față de cât am descărcat: sitemap-urile se comprimă de 10–20 de ori. */
const GZIP_RATIO = 10;
/** Un sitemap are cel mult 50 MB necomprimat (protocolul sitemaps.org); nici o arhivă nu dă mai mult. */
const MAX_GZIP_TEXT = 50 * 1024 * 1024;

function concat(chunks: Uint8Array[], total: number): Uint8Array {
  const buf = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    buf.set(c, at);
    at += c.length;
  }
  return buf;
}

/**
 * Textul răspunsului. Unele sitemap-uri vin ca arhive `.gz` (fără `Content-Encoding`, deci `fetch` nu le dezarhivează):
 * le recunoaștem după primii doi octeți și le dezarhivăm, cel mult `maxText` octeți.
 */
export async function decodeBody(buf: Uint8Array, maxText: number): Promise<string> {
  const gzip = buf[0] === 0x1f && buf[1] === 0x8b;
  return new TextDecoder("utf-8").decode(gzip ? await gunzipUpTo(buf, maxText) : buf);
}

function gunzipUpTo(buf: Uint8Array, cap: number): Promise<Uint8Array> {
  return new Promise((resolve) => {
    // Z_SYNC_FLUSH: o arhivă tăiată (citită parțial) dă tot ce are, în loc de eroare.
    const gz = createGunzip({ finishFlush: constants.Z_SYNC_FLUSH });
    const out: Uint8Array[] = [];
    let size = 0;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      gz.destroy();
      resolve(concat(out, size).subarray(0, Math.min(size, cap)));
    };
    gz.on("data", (c: Uint8Array) => {
      out.push(c);
      size += c.length;
      if (size >= cap) finish();
    });
    gz.on("end", finish);
    gz.on("error", finish);
    gz.end(buf);
  });
}

export const DEFAULT_USER_AGENT = "TagwatchBot/0.1 (+https://github.com/budagabrielchristian/Tagwatch)";

export class DisallowedError extends Error {
  readonly url: string;
  /**
   * N-am putut citi robots.txt (timeout, fără net, eroare 5xx), așa că nu citim nimic de acolo o oră. Nu e o interdicție
   * a magazinului: cine primește eroarea o tratează ca „magazinul nu răspunde” și reîncearcă mai târziu.
   */
  readonly unreadable: boolean;

  constructor(url: string, unreadable = false) {
    super(unreadable ? `n-am putut citi robots.txt pentru ${url}` : `robots.txt nu permite ${url}`);
    this.name = "DisallowedError";
    this.url = url;
    this.unreadable = unreadable;
  }
}

export class BlockedError extends Error {
  readonly host: string;
  readonly reason: string;
  readonly until: number;

  constructor(host: string, reason: string, until: number) {
    super(`${host} ne blochează (${reason}); pauză până la ${new Date(until).toISOString()}`);
    this.name = "BlockedError";
    this.host = host;
    this.reason = reason;
    this.until = until;
  }
}

export interface FetchedPage {
  url: string;
  status: number;
  html: string;
}

export interface FetcherOptions {
  userAgent?: string;
  /** Pauza minimă între două cereri la același magazin. */
  minDelayMs?: number;
  /** O pauză aleatoare în plus, ca să nu lovim la ore fixe. */
  jitterMs?: number;
  timeoutMs?: number;
  maxBytes?: number;
  /** Pauza după o blocare, apoi reîncercăm. Implicit 30 de minute; un `Retry-After` mai lung are prioritate. */
  backoffMs?: number;
  robotsTtlMs?: number;
  fetch?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

/**
 * `page`: paginile de produs (o cerere odată, cele urgente primele). `bulk`: sitemap-urile, care pot dura minute
 * întregi; au culoarul lor, ca să nu țină pe loc paginile. Pauza minimă dintre începuturile cererilor e aceeași
 * pentru ambele, deci ritmul către magazin rămâne cel politicos.
 */
export type Lane = "page" | "bulk";

/** `high`: un utilizator așteaptă pe pagină (produs deschis sau adăugat acum). */
export type Priority = "high" | "normal";

interface Job {
  priority: Priority;
  run: () => Promise<void>;
}

interface LaneState {
  busy: boolean;
  waiting: Job[];
}

interface HostState {
  nextAt: number;
  /** Când a plecat cu adevărat ultima cerere. */
  sentAt: number;
  blockedUntil: number;
  lanes: Record<Lane, LaneState>;
}

const DAY = 24 * 60 * 60 * 1000;
const CHALLENGE = /just a moment|cf-chl|challenge-platform|captcha|attention required|access denied/i;

export class PoliteFetcher {
  private readonly o: Required<FetcherOptions>;
  private readonly hosts = new Map<string, HostState>();
  private readonly robots = new Map<string, { robots: Robots; expires: number }>();
  private readonly robotsLoading = new Map<string, Promise<Robots>>();

  constructor(options: FetcherOptions = {}) {
    this.o = {
      userAgent: DEFAULT_USER_AGENT,
      minDelayMs: 5_000,
      jitterMs: 2_000,
      timeoutMs: 20_000,
      maxBytes: 5 * 1024 * 1024,
      backoffMs: 30 * 60 * 1000,
      robotsTtlMs: DAY,
      fetch: globalThis.fetch.bind(globalThis),
      now: Date.now,
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      random: Math.random,
      ...options,
    };
  }

  /** Până când e oprit magazinul după o blocare (0 dacă nu e). */
  blockedUntil(host: string): number {
    return this.hosts.get(host)?.blockedUntil ?? 0;
  }

  /**
   * Cere o pagină. Cererile la același magazin așteaptă una după alta.
   * `partialBytes`: citește doar începutul (sitemap-urile mari au zeci de MB; ne ajung primele linkuri).
   * `timeoutMs`: limita pentru această cerere, în locul celei implicite (un sitemap mare durează mai mult decât o pagină).
   */
  get(
    url: string,
    opts: { partialBytes?: number; timeoutMs?: number; lane?: Lane; priority?: Priority } = {},
  ): Promise<FetchedPage> {
    const lane = this.state(new URL(url).host).lanes[opts.lane ?? "page"];
    return new Promise<FetchedPage>((resolve, reject) => {
      const job: Job = {
        priority: opts.priority ?? "normal",
        run: () => this.fetchFollowing(url, 0, opts.partialBytes, opts.timeoutMs).then(resolve, reject),
      };
      // Cele urgente trec în fața celor obișnuite, dar nu una în fața alteia.
      const at = job.priority === "high" ? lane.waiting.findIndex((j) => j.priority !== "high") : -1;
      if (at >= 0) lane.waiting.splice(at, 0, job);
      else lane.waiting.push(job);
      this.pump(lane);
    });
  }

  private pump(lane: LaneState) {
    if (lane.busy) return;
    const job = lane.waiting.shift();
    if (!job) return;
    lane.busy = true;
    void job.run().finally(() => {
      lane.busy = false;
      this.pump(lane);
    });
  }

  private state(host: string): HostState {
    let s = this.hosts.get(host);
    if (!s) {
      s = {
        nextAt: 0,
        sentAt: -Infinity,
        blockedUntil: 0,
        lanes: { page: { busy: false, waiting: [] }, bulk: { busy: false, waiting: [] } },
      };
      this.hosts.set(host, s);
    }
    return s;
  }

  private async fetchFollowing(url: string, hops: number, partialBytes?: number, timeoutMs?: number): Promise<FetchedPage> {
    const target = new URL(url);
    const robots = await this.robotsFor(target.origin);
    if (!robots.isAllowed(target.pathname + target.search)) throw new DisallowedError(url, robots === DENY_ALL);

    const res = await this.request(target.href, robots, timeoutMs);
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      if (hops >= 3) throw new Error(`Prea multe redirecționări de la ${url}`);
      const next = new URL(res.headers.get("location")!, target).href;
      await res.body?.cancel();
      return this.fetchFollowing(next, hops + 1, partialBytes, timeoutMs);
    }

    const html = partialBytes ? await this.readStart(res, partialBytes) : await this.readBody(res);
    const host = target.host;

    const reason = blockReason(res.status, html);
    if (reason) throw this.block(host, reason, res.headers.get("retry-after"));
    return { url: target.href, status: res.status, html };
  }

  /** Oprește magazinul `backoffMs` (30 de minute), sau cât cere `Retry-After` dacă e mai mult; apoi reîncercăm. */
  private block(host: string, reason: string, retryAfterHeader: string | null): BlockedError {
    const state = this.state(host);
    const retryAfter = retryAfterMs(retryAfterHeader, this.o.now());
    state.blockedUntil = this.o.now() + Math.max(this.o.backoffMs, retryAfter ?? 0);
    return new BlockedError(host, reason, state.blockedUntil);
  }

  private async request(url: string, robots: Robots, timeoutMs = this.o.timeoutMs): Promise<Response> {
    const host = new URL(url).host;
    const state = this.state(host);
    if (state.blockedUntil > this.o.now()) {
      throw new BlockedError(host, "pauză după o blocare", state.blockedUntil);
    }
    const delay = Math.max(this.o.minDelayMs, (robots.crawlDelay ?? 0) * 1000);
    // Rezervăm locul înainte de așteptare: două culoare nu pornesc niciodată mai des de o dată la `delay`.
    const startAt = Math.max(this.o.now(), state.nextAt);
    state.nextAt = startAt + delay;
    const wait = startAt - this.o.now();
    if (wait > 0) await this.o.sleep(wait);
    // Un server ocupat trezește cererile târziu: dacă precedenta a plecat mai târziu decât plănuise, o așteptăm și pe ea.
    for (let left = state.sentAt + delay - this.o.now(); left > 0; left = state.sentAt + delay - this.o.now()) {
      await this.o.sleep(left);
    }
    if (state.blockedUntil > this.o.now()) {
      throw new BlockedError(host, "pauză după o blocare", state.blockedUntil);
    }

    state.sentAt = this.o.now();
    try {
      return await this.o.fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          "user-agent": this.o.userAgent,
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "accept-language": "ro-RO,ro;q=0.9",
        },
      });
    } finally {
      state.nextAt = Math.max(state.nextAt, this.o.now() + delay + Math.floor(this.o.random() * this.o.jitterMs));
    }
  }

  /** Primii `limit` octeți ai răspunsului; restul nu se mai descarcă. */
  private async readStart(res: Response, limit: number): Promise<string> {
    if (!res.body) return "";
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (total < limit) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    await reader.cancel().catch(() => {});
    // Dintr-o arhivă .gz trunchiată păstrăm ce s-a putut dezarhiva (cel mult de GZIP_RATIO ori cât am descărcat).
    return decodeBody(concat(chunks, total), Math.min(GZIP_RATIO * limit, MAX_GZIP_TEXT));
  }

  private async readBody(res: Response): Promise<string> {
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > this.o.maxBytes) {
      await res.body?.cancel();
      throw new Error(`Pagina e prea mare (${len} octeți)`);
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength > this.o.maxBytes) throw new Error(`Pagina e prea mare (${buf.byteLength} octeți)`);
    return decodeBody(new Uint8Array(buf), Math.min(GZIP_RATIO * this.o.maxBytes, MAX_GZIP_TEXT));
  }

  private robotsFor(origin: string): Promise<Robots> {
    const cached = this.robots.get(origin);
    if (cached && cached.expires > this.o.now()) return Promise.resolve(cached.robots);
    // Două culoare care încep în același timp citesc robots.txt o singură dată.
    let loading = this.robotsLoading.get(origin);
    if (!loading) {
      loading = this.loadRobots(origin).finally(() => this.robotsLoading.delete(origin));
      this.robotsLoading.set(origin, loading);
    }
    return loading;
  }

  private async loadRobots(origin: string): Promise<Robots> {
    let robots: Robots;
    try {
      // RFC 9309: robots.txt poate redirecționa (de ex. www → fără www); urmăm cel mult 5 pași.
      let url = `${origin}/robots.txt`;
      let res = await this.request(url, ALLOW_ALL);
      for (let hops = 0; res.status >= 300 && res.status < 400 && res.headers.get("location") && hops < 5; hops++) {
        await res.body?.cancel();
        url = new URL(res.headers.get("location")!, url).href;
        res = await this.request(url, ALLOW_ALL);
      }
      const body = await this.readBody(res);
      // Un 403 sau 429 chiar și la robots.txt: magazinul nu vrea robotul nostru. Ne oprim, nu ocolim.
      const reason = blockReason(res.status, body);
      if (reason) throw this.block(new URL(origin).host, reason, res.headers.get("retry-after"));
      if (res.ok) robots = parseRobots(body, this.o.userAgent);
      else if (res.status >= 400 && res.status < 500) robots = ALLOW_ALL;
      else robots = DENY_ALL;
    } catch (e) {
      if (e instanceof BlockedError) throw e;
      robots = DENY_ALL;
    }
    // Dacă n-am putut citi robots.txt, reîncercăm peste o oră, nu peste o zi.
    const ttl = robots === DENY_ALL ? 60 * 60 * 1000 : this.o.robotsTtlMs;
    this.robots.set(origin, { robots, expires: this.o.now() + ttl });
    return robots;
  }
}

function blockReason(status: number, html: string): string | null {
  if (status === 429) return "429 prea multe cereri";
  const challenged = (status === 403 || status === 503) && CHALLENGE.test(html.slice(0, 20_000));
  if (challenged) return "pagină de verificare anti-bot";
  if (status === 403) return "403 acces interzis";
  return null;
}

function retryAfterMs(header: string | null, now: number): number | null {
  if (!header) return null;
  const secs = Number(header);
  if (Number.isFinite(secs)) return secs * 1000;
  const at = Date.parse(header);
  return Number.isFinite(at) ? Math.max(0, at - now) : null;
}
