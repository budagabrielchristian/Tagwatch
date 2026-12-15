import { describe, expect, it } from "vitest";
import { gzipSync } from "node:zlib";
import { BlockedError, DisallowedError, parseRobots, parseSitemap, PoliteFetcher } from "../src/index.ts";

describe("robots.txt", () => {
  const txt = `
User-agent: *
Disallow: /cauta/
Disallow: /*?q=
Disallow: /ajax$
Allow: /cauta/permis
Crawl-delay: 2

User-agent: TagwatchBot
User-agent: OtherBot
Disallow: /secret

User-agent: BadBot
Disallow: /

Sitemap: https://s.ro/sitemap.xml`;

  it("folosește grupul `*` pentru un robot fără grup propriu", () => {
    const r = parseRobots(txt, "SomeBot/1.0");
    expect(r.isAllowed("/produs-bp1")).toBe(true);
    expect(r.isAllowed("/cauta/tv")).toBe(false);
    expect(r.isAllowed("/cauta/permis/x")).toBe(true);
    expect(r.isAllowed("/tv?q=lg")).toBe(false);
    expect(r.isAllowed("/ajax")).toBe(false);
    expect(r.isAllowed("/ajax/x")).toBe(true);
    expect(r.crawlDelay).toBe(2);
    expect(r.sitemaps).toEqual(["https://s.ro/sitemap.xml"]);
  });

  it("folosește doar grupul propriu când există", () => {
    const r = parseRobots(txt, "TagwatchBot/0.1 (+https://x)");
    expect(r.isAllowed("/secret/a")).toBe(false);
    expect(r.isAllowed("/cauta/tv")).toBe(true);
  });

  it("Disallow: / blochează tot, Disallow gol nu blochează nimic", () => {
    expect(parseRobots(txt, "BadBot").isAllowed("/x")).toBe(false);
    expect(parseRobots("User-agent: *\nDisallow:", "A").isAllowed("/x")).toBe(true);
  });
});

/** Un server fals cu ceas fals, ca să testăm pauzele fără să așteptăm. */
function harness(routes: Record<string, (n: number) => Response>) {
  let clock = 1_000_000;
  const log: { url: string; at: number }[] = [];
  const counts = new Map<string, number>();
  const fetcher = new PoliteFetcher({
    minDelayMs: 5_000,
    jitterMs: 0,
    backoffMs: 60_000,
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
    fetch: (async (input: string | URL | Request) => {
      const url = String(input);
      log.push({ url, at: clock });
      const n = (counts.get(url) ?? 0) + 1;
      counts.set(url, n);
      const route = routes[url];
      return route ? route(n) : new Response("not found", { status: 404 });
    }) as typeof fetch,
  });
  return { fetcher, log, advance: (ms: number) => (clock += ms) };
}

const html = (body: string, status = 200, headers: Record<string, string> = {}) =>
  new Response(body, { status, headers: { "content-type": "text/html", ...headers } });

describe("PoliteFetcher", () => {
  it("citește robots.txt o dată și lasă cel puțin 5 s între cereri", async () => {
    const { fetcher, log } = harness({
      "https://s.ro/robots.txt": () => html("User-agent: *\nDisallow: /cauta/"),
      "https://s.ro/a": () => html("A"),
      "https://s.ro/b": () => html("B"),
    });
    const [a, b] = await Promise.all([fetcher.get("https://s.ro/a"), fetcher.get("https://s.ro/b")]);
    expect([a.html, b.html]).toEqual(["A", "B"]);
    expect(log.map((l) => l.url)).toEqual(["https://s.ro/robots.txt", "https://s.ro/a", "https://s.ro/b"]);
    expect(log[1]!.at - log[0]!.at).toBeGreaterThanOrEqual(5_000);
    expect(log[2]!.at - log[1]!.at).toBeGreaterThanOrEqual(5_000);
  });

  it("nu cere paginile interzise de robots.txt", async () => {
    const { fetcher, log } = harness({ "https://s.ro/robots.txt": () => html("User-agent: *\nDisallow: /cauta/") });
    const e = await fetcher.get("https://s.ro/cauta/tv").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(DisallowedError);
    expect((e as DisallowedError).unreadable).toBe(false);
    expect(log).toHaveLength(1);
  });

  it("verifică robots.txt și la redirecționări", async () => {
    const { fetcher } = harness({
      "https://s.ro/robots.txt": () => html("User-agent: *\nDisallow: /cauta/"),
      "https://s.ro/vechi": () => new Response(null, { status: 301, headers: { location: "/cauta/x" } }),
    });
    await expect(fetcher.get("https://s.ro/vechi")).rejects.toBeInstanceOf(DisallowedError);
  });

  it("urmează redirecționarea robots.txt (www → fără www) și îi aplică regulile", async () => {
    const { fetcher } = harness({
      "https://www.s.ro/robots.txt": () => new Response(null, { status: 301, headers: { location: "https://s.ro/robots.txt" } }),
      "https://s.ro/robots.txt": () => html("User-agent: *\nDisallow: /cauta/"),
      "https://www.s.ro/produs": () => html("P"),
    });
    expect((await fetcher.get("https://www.s.ro/produs")).html).toBe("P");
    await expect(fetcher.get("https://www.s.ro/cauta/tv")).rejects.toBeInstanceOf(DisallowedError);
  });

  it("fără robots.txt (404) totul e permis", async () => {
    const { fetcher } = harness({ "https://s.ro/a": () => html("A") });
    expect((await fetcher.get("https://s.ro/a")).html).toBe("A");
  });

  it("nu cere nimic dacă robots.txt răspunde cu eroare de server", async () => {
    const { fetcher } = harness({ "https://s.ro/robots.txt": () => html("down", 500), "https://s.ro/a": () => html("A") });
    const e = await fetcher.get("https://s.ro/a").catch((x: unknown) => x);
    expect(e).toBeInstanceOf(DisallowedError);
    // Nu e o interdicție: magazinul nu răspunde, iar cine primește eroarea reîncearcă mai târziu.
    expect((e as DisallowedError).unreadable).toBe(true);
  });

  it("la 429 se oprește pe acel magazin și respectă Retry-After", async () => {
    const { fetcher, log, advance } = harness({
      "https://s.ro/robots.txt": () => html(""),
      "https://s.ro/a": (n) => (n === 1 ? html("slow down", 429, { "retry-after": "7200" }) : html("A")),
    });
    await expect(fetcher.get("https://s.ro/a")).rejects.toBeInstanceOf(BlockedError);
    const before = log.length;
    await expect(fetcher.get("https://s.ro/a")).rejects.toThrow(/pauză/);
    expect(log.length).toBe(before);
    advance(2 * 60 * 60 * 1000);
    expect((await fetcher.get("https://s.ro/a")).html).toBe("A");
  });

  it("nu încearcă să treacă de o pagină de verificare anti-bot; reîncearcă după aceeași pauză", async () => {
    const challenge = () => html("<title>Just a moment...</title>", 403);
    const { fetcher, advance } = harness({ "https://s.ro/robots.txt": () => html(""), "https://s.ro/a": challenge });
    const e1 = await fetcher.get("https://s.ro/a").catch((e: unknown) => e);
    expect(e1).toBeInstanceOf(BlockedError);
    expect((e1 as BlockedError).reason).toMatch(/verificare/);
    advance(60_000);
    const e2 = (await fetcher.get("https://s.ro/a").catch((e: unknown) => e)) as BlockedError;
    // Pauza nu crește: a doua blocare se termină la o pauză după a doua încercare.
    expect(e2.until - (e1 as BlockedError).until).toBe(60_000);
  });

  it("un 403 la robots.txt înseamnă blocare, nu „interzis”", async () => {
    const { fetcher, log } = harness({
      "https://s.ro/robots.txt": () => html("<title>403 Forbidden</title>", 403),
      "https://s.ro/a": () => html("A"),
    });
    await expect(fetcher.get("https://s.ro/a")).rejects.toBeInstanceOf(BlockedError);
    await expect(fetcher.get("https://s.ro/a")).rejects.toBeInstanceOf(BlockedError);
    expect(log.map((l) => l.url)).toEqual(["https://s.ro/robots.txt"]);
  });

  it("un 404 de produs nu e o blocare", async () => {
    const { fetcher } = harness({ "https://s.ro/robots.txt": () => html("") });
    expect((await fetcher.get("https://s.ro/disparut")).status).toBe(404);
  });

  it("o cerere urgentă trece în fața celor obișnuite care așteaptă", async () => {
    const { fetcher, log } = harness({
      "https://s.ro/robots.txt": () => html(""),
      "https://s.ro/x": () => html("x"),
      "https://s.ro/y": () => html("y"),
      "https://s.ro/z": () => html("z"),
    });
    await Promise.all([
      fetcher.get("https://s.ro/x"),
      fetcher.get("https://s.ro/y"),
      fetcher.get("https://s.ro/z", { priority: "high" }),
    ]);
    expect(log.map((l) => l.url)).toEqual(["https://s.ro/robots.txt", "https://s.ro/x", "https://s.ro/z", "https://s.ro/y"]);
  });

  it("un sitemap lung nu ține pe loc paginile de produs, dar ritmul dintre cereri rămâne", async () => {
    // Ceas real, cu o pauză scurtă: două așteptări simultane nu se pot simula cu ceasul fals.
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const log: { url: string; at: number }[] = [];
    const routes: Record<string, () => Response | Promise<Response>> = {
      "https://s.ro/robots.txt": () => html(""),
      "https://s.ro/sitemap.xml": () => gate.then(() => html("<urlset></urlset>")),
      "https://s.ro/a": () => html("A"),
      "https://s.ro/b": () => html("B"),
    };
    const fetcher = new PoliteFetcher({
      minDelayMs: 60,
      jitterMs: 0,
      fetch: (async (input: string | URL | Request) => {
        log.push({ url: String(input), at: Date.now() });
        return routes[String(input)]!();
      }) as typeof fetch,
    });
    const bulk = fetcher.get("https://s.ro/sitemap.xml", { lane: "bulk" });
    const reading = Promise.all([fetcher.get("https://s.ro/a"), fetcher.get("https://s.ro/b")]);
    // Serverul ocupat 90 ms: prima cerere pleacă târziu, iar următoarea tot trebuie să păstreze pauza.
    await new Promise((r) => setTimeout(r, 20));
    for (const end = Date.now() + 90; Date.now() < end; );
    const pages = await reading;
    expect(pages.map((p) => p.html)).toEqual(["A", "B"]);
    release();
    expect((await bulk).status).toBe(200);
    expect(log.map((l) => l.url)).toEqual(["https://s.ro/robots.txt", "https://s.ro/sitemap.xml", "https://s.ro/a", "https://s.ro/b"]);
    for (let i = 1; i < log.length; i++) expect(log[i]!.at - log[i - 1]!.at).toBeGreaterThanOrEqual(55);
  });
});

describe("sitemap-uri .gz", () => {
  const urls = Array.from({ length: 3000 }, (_, i) => `<url><loc>https://s.ro/p/produs-${i}</loc></url>`).join("");
  const xml = `<?xml version="1.0"?><urlset>${urls}</urlset>`;
  const gz = new Uint8Array(gzipSync(xml));
  const routes = {
    "https://s.ro/robots.txt": () => html("User-agent: *\nAllow: /"),
    "https://s.ro/sitemap.xml.gz": () => new Response(gz, { headers: { "content-type": "application/x-gzip" } }),
  };

  it("dezarhivează o arhivă întreagă", async () => {
    const { fetcher } = harness(routes);
    const page = await fetcher.get("https://s.ro/sitemap.xml.gz");
    expect(page.html).toBe(xml);
    expect(parseSitemap(page.html).urls).toHaveLength(3000);
  });

  it("dintr-o arhivă citită pe jumătate păstrează linkurile întregi", async () => {
    const { fetcher } = harness(routes);
    const page = await fetcher.get("https://s.ro/sitemap.xml.gz", { partialBytes: Math.floor(gz.length / 2) });
    const found = parseSitemap(page.html).urls;
    expect(found.length).toBeGreaterThan(100);
    expect(found.length).toBeLessThan(3000);
    expect(found.every((u) => /^https:\/\/s\.ro\/p\/produs-\d+$/.test(u))).toBe(true);
  });

  it("nu lasă o arhivă să crească peste limită", async () => {
    const { fetcher } = harness(routes);
    const page = await fetcher.get("https://s.ro/sitemap.xml.gz", { partialBytes: 1000 });
    expect(page.html.length).toBeLessThanOrEqual(10 * 1000);
  });
});
