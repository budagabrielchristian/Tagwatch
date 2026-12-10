/**
 * robots.txt după RFC 9309: alegem grupul cel mai specific pentru robotul nostru (altfel `*`),
 * apoi regula cu potrivirea cea mai lungă câștigă; la egalitate câștigă Allow.
 */

interface Rule {
  allow: boolean;
  pattern: string;
}

export interface Robots {
  isAllowed(pathAndQuery: string): boolean;
  /** `Crawl-delay` din grupul nostru, în secunde, dacă există. */
  crawlDelay: number | null;
  sitemaps: string[];
}

interface Group {
  agents: string[];
  rules: Rule[];
  crawlDelay: number | null;
}

function parseGroups(text: string): { groups: Group[]; sitemaps: string[] } {
  const groups: Group[] = [];
  const sitemaps: string[] = [];
  let cur: Group | null = null;
  let lastWasAgent = false;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const value = m[2]!.trim();

    if (key === "user-agent") {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], rules: [], crawlDelay: null };
        groups.push(cur);
      }
      cur.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === "sitemap") {
      sitemaps.push(value);
    } else if (cur && (key === "allow" || key === "disallow")) {
      // „Disallow:” gol înseamnă „totul e permis”: nu adăugăm nicio regulă.
      if (value) cur.rules.push({ allow: key === "allow", pattern: value });
    } else if (cur && key === "crawl-delay") {
      const n = Number(value);
      if (Number.isFinite(n) && n >= 0) cur.crawlDelay = n;
    }
  }
  return { groups, sitemaps };
}

function toRegExp(pattern: string): RegExp {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

/** Decodează %XX ca să comparăm la fel căile codate și necodate. */
function normalise(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

export function parseRobots(text: string, userAgent: string): Robots {
  const { groups, sitemaps } = parseGroups(text);
  const token = userAgent.toLowerCase().split(/[/\s]/)[0]!;

  const specific = groups.filter((g) => g.agents.some((a) => a !== "*" && token.startsWith(a)));
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes("*"));
  const rules = chosen.flatMap((g) => g.rules).map((r) => ({ ...r, re: toRegExp(normalise(r.pattern)) }));
  const crawlDelay = chosen.map((g) => g.crawlDelay).find((d) => d !== null) ?? null;

  return {
    crawlDelay,
    sitemaps,
    isAllowed(pathAndQuery) {
      const path = normalise(pathAndQuery);
      if (path === "/robots.txt") return true;
      let best: { allow: boolean; length: number } | null = null;
      for (const r of rules) {
        if (!r.re.test(path)) continue;
        const length = r.pattern.length;
        if (!best || length > best.length || (length === best.length && r.allow)) best = { allow: r.allow, length };
      }
      return best ? best.allow : true;
    },
  };
}

/** Fără robots.txt (404) totul e permis. Dacă nu-l putem citi (5xx, timeout), nu cerem nimic. */
export const ALLOW_ALL: Robots = { isAllowed: () => true, crawlDelay: null, sitemaps: [] };
export const DENY_ALL: Robots = { isAllowed: () => false, crawlDelay: null, sitemaps: [] };
