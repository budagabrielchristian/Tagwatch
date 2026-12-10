import { ALLOW_ALL, DENY_ALL, parseRobots, type Robots } from "./robots.ts";

/**
 * Cererile scraper-ului, cu regulile din docs/surse-scraping.md:
 * - respectă robots.txt (și Crawl-delay), verificat la fiecare redirect;
 * - o singură cerere odată pe magazin, cu pauză între ele;
 * - la 429, la o pagină de verificare (Cloudflare, CAPTCHA) sau la 403 se oprește pe acel magazin
 *   și reîncearcă mult mai târziu. Nu încearcă niciodată să treacă de verificare.
 */

export const DEFAULT_USER_AGENT = "TagwatchBot/0.1 (+https://github.com/budagabrielchristian/Tagwatch)";

export class DisallowedError extends Error {
  readonly url: string;

  constructor(url: string) {
    super(`robots.txt nu permite ${url}`);
    this.name = "DisallowedError";
    this.url = url;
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
  /** Prima pauză după o blocare; se dublează la fiecare blocare la rând, până la o zi. */
  backoffMs?: number;
  robotsTtlMs?: number;
  fetch?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

interface HostState {
  nextAt: number;
  blockedUntil: number;
  strikes: number;
  queue: Promise<unknown>;
}

const DAY = 24 * 60 * 60 * 1000;
const CHALLENGE = /just a moment|cf-chl|challenge-platform|captcha|attention required|access denied/i;

export class PoliteFetcher {
  private readonly o: Required<FetcherOptions>;
  private readonly hosts = new Map<string, HostState>();
  private readonly robots = new Map<string, { robots: Robots; expires: number }>();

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

  /** Cere o pagină. Cererile la același magazin așteaptă una după alta. */
  get(url: string): Promise<FetchedPage> {
    const host = new URL(url).host;
    const state = this.state(host);
    const run = state.queue.then(() => this.fetchFollowing(url, 0));
    state.queue = run.catch(() => undefined);
    return run;
  }

  private state(host: string): HostState {
    let s = this.hosts.get(host);
    if (!s) {
      s = { nextAt: 0, blockedUntil: 0, strikes: 0, queue: Promise.resolve() };
      this.hosts.set(host, s);
    }
    return s;
  }

  private async fetchFollowing(url: string, hops: number): Promise<FetchedPage> {
    const target = new URL(url);
    const robots = await this.robotsFor(target.origin);
    if (!robots.isAllowed(target.pathname + target.search)) throw new DisallowedError(url);

    const res = await this.request(target.href, robots);
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      if (hops >= 3) throw new Error(`Prea multe redirecționări de la ${url}`);
      const next = new URL(res.headers.get("location")!, target).href;
      await res.body?.cancel();
      return this.fetchFollowing(next, hops + 1);
    }

    const html = await this.readBody(res);
    const host = target.host;
    const state = this.state(host);

    const reason = blockReason(res.status, html);
    if (reason) throw this.block(host, reason, res.headers.get("retry-after"));
    if (res.status < 400) state.strikes = 0;
    return { url: target.href, status: res.status, html };
  }

  /** Oprește magazinul: prima pauză `backoffMs`, apoi dublă la fiecare blocare la rând, cel mult o zi. */
  private block(host: string, reason: string, retryAfterHeader: string | null): BlockedError {
    const state = this.state(host);
    state.strikes += 1;
    const backoff = Math.min(this.o.backoffMs * 2 ** (state.strikes - 1), DAY);
    const retryAfter = retryAfterMs(retryAfterHeader, this.o.now());
    state.blockedUntil = this.o.now() + Math.max(backoff, retryAfter ?? 0);
    return new BlockedError(host, reason, state.blockedUntil);
  }

  private async request(url: string, robots: Robots): Promise<Response> {
    const host = new URL(url).host;
    const state = this.state(host);
    if (state.blockedUntil > this.o.now()) {
      throw new BlockedError(host, "pauză după o blocare", state.blockedUntil);
    }
    const wait = state.nextAt - this.o.now();
    if (wait > 0) await this.o.sleep(wait);

    const delay = Math.max(this.o.minDelayMs, (robots.crawlDelay ?? 0) * 1000);
    try {
      return await this.o.fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(this.o.timeoutMs),
        headers: {
          "user-agent": this.o.userAgent,
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "accept-language": "ro-RO,ro;q=0.9",
        },
      });
    } finally {
      state.nextAt = this.o.now() + delay + Math.floor(this.o.random() * this.o.jitterMs);
    }
  }

  private async readBody(res: Response): Promise<string> {
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > this.o.maxBytes) {
      await res.body?.cancel();
      throw new Error(`Pagina e prea mare (${len} octeți)`);
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength > this.o.maxBytes) throw new Error(`Pagina e prea mare (${buf.byteLength} octeți)`);
    return new TextDecoder("utf-8").decode(buf);
  }

  private async robotsFor(origin: string): Promise<Robots> {
    const cached = this.robots.get(origin);
    if (cached && cached.expires > this.o.now()) return cached.robots;

    let robots: Robots;
    try {
      const res = await this.request(`${origin}/robots.txt`, ALLOW_ALL);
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
