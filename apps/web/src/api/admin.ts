import { StoreCode } from "@tagwatch/shared";
import { z } from "zod";

/** Starea unui magazin, cum o dă `GET /api/admin/stores`. */
export const StoreHealth = z.object({
  store: StoreCode,
  scraper: z.boolean(),
  products: z.number(),
  attempts24h: z.number(),
  ok: z.number(),
  suspect: z.number(),
  blocked: z.number(),
  failed: z.number(),
  notFound: z.number(),
  successRate: z.number().nullable(),
  avgMs: z.number().nullable(),
  lastOkAt: z.string().nullable(),
  blockedUntil: z.string().nullable(),
  catalogItems: z.number(),
  catalogAt: z.string().nullable(),
  catalogError: z.string().nullable(),
  check: z
    .object({
      status: z.enum(["ok", "changed", "blocked", "empty"]),
      problems: z.array(z.string()),
      at: z.string(),
      since: z.string(),
    })
    .nullable(),
});
export type StoreHealth = z.infer<typeof StoreHealth>;

/** Tokenul de admin stă doar în tab-ul ăsta (sessionStorage), nu în cookie: se pierde la închidere. */
const KEY = "tagwatch-admin-token";
export const adminToken = {
  get: () => sessionStorage.getItem(KEY),
  set: (t: string) => sessionStorage.setItem(KEY, t),
  clear: () => sessionStorage.removeItem(KEY),
};

export class AdminDenied extends Error {}

async function adminRequest(path: string, init?: RequestInit) {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", "x-admin-token": adminToken.get() ?? "", ...init?.headers },
  });
  // Rutele de admin răspund 404 la un token greșit, ca să nu se vadă că există.
  if (res.status === 404) throw new AdminDenied("Token greșit.");
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `Eroare ${res.status}`);
  return res.json() as Promise<unknown>;
}

export const adminApi = {
  stores: async () => z.array(StoreHealth).parse(await adminRequest("/admin/stores")),
  checkNow: (stores?: string[]) => adminRequest("/admin/stores/check", { method: "POST", body: JSON.stringify({ stores }) }),
};

export type Level = "ok" | "warn" | "bad" | "off" | "pending";

/** Ce arătăm pentru un magazin: un nivel (bifă, avertisment, problemă) și, unde nu e totul bine, ce anume. */
export function storeState(s: StoreHealth, now = Date.now()): { level: Level; lines: string[] } {
  if (!s.scraper) return { level: "off", lines: ["Fără scraper: doar cu acordul magazinului."] };
  const bad: string[] = [];
  const warn: string[] = [];
  if (s.blockedUntil && new Date(s.blockedUntil).getTime() > now) bad.push(`Ne blochează: așteptăm până la ${clock(s.blockedUntil)}.`);
  if (s.check?.status === "changed") bad.push("Și-a schimbat pagina:", ...s.check.problems);
  // Blocarea de acum spune deja tot; cea din verificare contează doar după ce a trecut.
  if (s.check?.status === "blocked" && !bad.length) warn.push(...(s.check.problems.length ? s.check.problems : ["Verificarea zilnică a fost blocată."]));
  if (s.attempts24h >= 5 && s.successRate !== null && s.successRate < 0.8) {
    warn.push(`Doar ${s.ok} din ${s.attempts24h} citiri reușite în ultimele 24 de ore (${s.failed} eșuate, ${s.blocked} blocate).`);
  }
  if (s.catalogError) warn.push(`Catalog: ${s.catalogError}`);
  if (bad.length) return { level: "bad", lines: [...bad, ...warn] };
  if (warn.length) return { level: "warn", lines: warn };
  if (!s.check || s.check.status === "empty") return { level: "pending", lines: ["Încă neverificat: n-avem produse de verificat."] };
  return { level: "ok", lines: [] };
}

const clock = (iso: string) => new Intl.DateTimeFormat("ro-RO", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
