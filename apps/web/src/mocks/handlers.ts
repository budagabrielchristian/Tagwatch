import {
  AddProductInput,
  ChangePasswordInput,
  ForgotPasswordInput,
  LIVE_STORES,
  LoginInput,
  ResetPasswordInput,
  parseProductUrl,
  RegisterInput,
  storeHonesty,
  UpdateAccountInput,
  UpsertWatchInput,
  UserSettings,
} from "@tagwatch/shared";
import { delay, http, HttpResponse } from "msw";
import { z } from "zod";
import { auth } from "./auth";
import { catalogByUrl, searchCatalog } from "./catalog";
import { db } from "./db";

/** Doherty: răspunsurile simulate vin în 80–160ms, ca un API rapid. Scraping-ul rulează separat, în fundal. */
const fast = () => delay(80 + Math.random() * 80);

const unauthorized = () => HttpResponse.json({ error: "Conectează-te ca să continui." }, { status: 401 });

/** Primul mesaj de eroare din Zod, cu câmpul lui, pentru formulare. */
function invalid(error: z.ZodError) {
  const issue = error.issues[0];
  return HttpResponse.json({ error: issue?.message ?? "Date invalide.", field: String(issue?.path[0] ?? "") }, { status: 422 });
}

/** Rutele de mai jos de "guarded" cer sesiune; fără ea răspund 401. */
const guarded = (handler: Parameters<typeof http.get>[1]): Parameters<typeof http.get>[1] =>
  (info) => (auth.me() ? handler(info) : fast().then(unauthorized));

const authHandlers = [
  http.get("/api/me", async () => {
    await fast();
    // Vizitatorul primește null, nu 401: nu e o eroare să nu ai cont.
    return HttpResponse.json(auth.me());
  }),

  http.post("/api/auth/register", async ({ request }) => {
    await delay(350);
    const body = RegisterInput.safeParse(await request.json());
    if (!body.success) return invalid(body.error);
    const r = await auth.register(body.data.name, body.data.email, body.data.password);
    return "error" in r ? HttpResponse.json(r, { status: 409 }) : HttpResponse.json(r, { status: 201 });
  }),

  http.post("/api/auth/login", async ({ request }) => {
    await delay(350);
    const body = LoginInput.safeParse(await request.json());
    if (!body.success) return invalid(body.error);
    const u = await auth.login(body.data.email, body.data.password);
    return u ? HttpResponse.json(u) : HttpResponse.json({ error: "Emailul sau parola nu se potrivesc." }, { status: 401 });
  }),

  http.post("/api/auth/forgot", async ({ request }) => {
    await delay(350);
    const body = ForgotPasswordInput.safeParse(await request.json());
    if (!body.success) return invalid(body.error);
    auth.forgot(body.data.email);
    return new HttpResponse(null, { status: 204 });
  }),

  http.post("/api/auth/reset", async ({ request }) => {
    await delay(350);
    const body = ResetPasswordInput.safeParse(await request.json());
    if (!body.success) return invalid(body.error);
    const u = await auth.reset(body.data.token, body.data.password);
    if (u === "same") return HttpResponse.json({ error: "Parola nouă trebuie să fie diferită de cea de acum.", field: "password" }, { status: 422 });
    return u
      ? HttpResponse.json(u)
      : HttpResponse.json({ error: "Linkul a expirat sau a fost folosit. Cere unul nou.", field: "token" }, { status: 410 });
  }),

  http.post("/api/auth/demo", async () => {
    await fast();
    return HttpResponse.json(auth.loginDemo());
  }),

  http.post("/api/auth/logout", async () => {
    await fast();
    auth.logout();
    return new HttpResponse(null, { status: 204 });
  }),

  http.patch("/api/me", guarded(async ({ request }) => {
    await fast();
    const body = UpdateAccountInput.safeParse(await request.json());
    if (!body.success) return invalid(body.error);
    const r = auth.update(body.data);
    if (!r) return unauthorized();
    return "error" in r ? HttpResponse.json(r, { status: 409 }) : HttpResponse.json(r);
  })),

  http.post("/api/me/password", guarded(async ({ request }) => {
    await delay(300);
    const body = ChangePasswordInput.safeParse(await request.json());
    if (!body.success) return invalid(body.error);
    const r = await auth.changePassword(body.data.current, body.data.next);
    if (r === "wrong") return HttpResponse.json({ error: "Parola de acum nu se potrivește.", field: "current" }, { status: 422 });
    if (r === "same") return HttpResponse.json({ error: "Parola nouă trebuie să fie diferită de cea de acum.", field: "next" }, { status: 422 });
    return r === "ok" ? new HttpResponse(null, { status: 204 }) : unauthorized();
  })),

  http.delete("/api/me", guarded(async () => {
    await delay(300);
    auth.deleteAccount();
    return new HttpResponse(null, { status: 204 });
  })),

  http.get("/api/me/export", guarded(async () => {
    await fast();
    return HttpResponse.json({ account: auth.me(), settings: auth.settings(), ...db.exportData() });
  })),

  http.get("/api/me/settings", guarded(async () => {
    await fast();
    return HttpResponse.json(auth.settings());
  })),

  http.put("/api/me/settings", guarded(async ({ request }) => {
    await fast();
    const body = UserSettings.safeParse(await request.json());
    if (!body.success) return invalid(body.error);
    return HttpResponse.json(auth.saveSettings(body.data));
  })),

  http.get("/api/me/stats", guarded(async () => {
    await fast();
    return HttpResponse.json(db.stats());
  })),

];

/** Starea magazinelor pentru /admin, inventată: câteva cazuri din fiecare fel. Orice token e primit. */
const mockStores = () => {
  const now = Date.now();
  const ago = (h: number) => new Date(now - h * 3_600_000).toISOString();
  const row = (store: string, extra: Record<string, unknown> = {}) => ({
    store, scraper: true, products: 12, attempts24h: 30, ok: 30, suspect: 0, blocked: 0, failed: 0, notFound: 0,
    successRate: 1, avgMs: 900, lastOkAt: ago(1), blockedUntil: null, catalogItems: 48_210, catalogAt: ago(30), catalogError: null,
    check: { status: "ok", problems: [], at: ago(3), since: ago(72) }, ...extra,
  });
  return [
    row("forit"),
    row("carrefour"),
    row("lidl", { check: { status: "changed", problems: ["https://www.lidl.ro/p/produs/p100: lidl: pagina nu are preț în datele structurate", "nu mai găsim poza în pagină"], at: ago(2), since: ago(2) } }),
    row("ozone", { ok: 12, failed: 18, successRate: 0.4 }),
    row("motivi", { products: 0, attempts24h: 0, ok: 0, successRate: null, catalogItems: 0, catalogError: "n-am găsit produse în sitemap", check: { status: "empty", problems: [], at: ago(3), since: ago(3) } }),
    row("jysk", { blockedUntil: new Date(now + 20 * 60_000).toISOString(), check: { status: "blocked", problems: ["blocat: 429"], at: ago(1), since: ago(1) } }),
    row("altex", { scraper: false, products: 0, attempts24h: 0, ok: 0, successRate: null, catalogItems: 0, check: null }),
  ];
};

/**
 * Scoruri de probă pentru `npm run dev:mock`, făcute din verdicte inventate (nu sunt date despre magazinele reale).
 * Primul magazin n-are încă destule reduceri verificate, ca să se vadă și starea „încă strângem istoric”.
 */
const mockHonesty = () =>
  LIVE_STORES.map((store, i) => {
    const codes = ["REALA", "EXAGERATA", "UMFLATA", "FALSA", "DATE_INSUFICIENTE"] as const;
    const verdicts = i === 0 ? [] : Array.from({ length: 6 + ((i * 7) % 30) }, (_, k) => ({
      code: codes[(k * (i + 3)) % codes.length]!,
      advertisedPct: 0.2 + ((k % 4) * 0.05),
      realPct: 0.05 + ((k % 3) * 0.05),
    }));
    return storeHonesty(store, [{ verdicts, changes: 3 + (i % 5), trackedDays: 120, discountedDays: 20 + i }], new Date().toISOString());
  });

export const handlers = [
  ...authHandlers,

  http.get("/api/stores/honesty", async () => {
    await fast();
    return HttpResponse.json(mockHonesty());
  }),
  http.get("/api/stores/:code/honesty", async ({ params }) => {
    await fast();
    const found = mockHonesty().find((s) => s.store === params.code);
    return found ? HttpResponse.json(found) : HttpResponse.json({ error: "Nu citim prețurile de la acest magazin." }, { status: 404 });
  }),

  http.get("/api/admin/stores", async ({ request }) => {
    await fast();
    if (!request.headers.get("x-admin-token")) return HttpResponse.json({ error: "Nu există." }, { status: 404 });
    return HttpResponse.json(mockStores());
  }),
  http.post("/api/admin/stores/check", async () => {
    await fast();
    return HttpResponse.json({ started: [] });
  }),

  http.get("/api/products", guarded(async () => {
    await fast();
    return HttpResponse.json(db.list());
  })),

  // Produsele tale, cu un număr inventat de persoane, ca să se vadă focul în mai multe mărimi.
  http.get("/api/trending", guarded(async ({ request }) => {
    await fast();
    const limit = Number(new URL(request.url).searchParams.get("limit")) || 48;
    const list = db.list().map((p, i) => ({ ...p, watchers: [57, 23, 9, 4, 2, 1][i % 6]!, mine: true }));
    return HttpResponse.json(list.sort((a, b) => b.watchers - a.watchers).slice(0, limit));
  })),

  http.get("/api/products/:id", async ({ params }) => {
    await fast();
    const id = String(params.id);
    if (!auth.me()) return unauthorized();
    const p = db.get(id);
    return p ? HttpResponse.json(p) : HttpResponse.json({ error: "Produsul nu există." }, { status: 404 });
  }),

  http.get("/api/search", guarded(async ({ request }) => {
    await fast();
    const params = new URL(request.url).searchParams;
    const q = params.get("q") ?? "";
    const stores = auth.settings()?.preferences.stores;
    // `all=1`: toate rezultatele, pentru pagina de căutare cu filtre; altfel primele 8, pentru lista de sub câmp.
    const found = searchCatalog(q, db.list(), params.get("all") === "1" ? null : 8);
    return HttpResponse.json(found.filter((r) => !stores || stores.includes(r.store)));
  })),

  /** Ce știm despre un link lipit înainte de a-l urmări: titlul, prețul și mărimile, dacă are. */
  http.get("/api/preview", guarded(async ({ request }) => {
    await fast();
    const parsed = parseProductUrl(new URL(request.url).searchParams.get("url") ?? "");
    return HttpResponse.json(parsed ? catalogByUrl(parsed.store, parsed.externalId) : null);
  })),

  http.post("/api/products", guarded(async ({ request }) => {
    await fast();
    const body = AddProductInput.safeParse(await request.json());
    if (!body.success) return HttpResponse.json({ error: "Alege un produs din căutare." }, { status: 422 });
    const result = db.add(body.data.url, body.data);
    if ("error" in result) {
      return HttpResponse.json(result, { status: result.existingId ? 409 : 422 });
    }
    return HttpResponse.json(result.product, { status: 201 });
  })),

  /** Pagina unui produs neurmărit. Fără server n-avem prețul lui, deci se deschid doar cele urmărite. */
  http.post("/api/products/open", guarded(async ({ request }) => {
    await fast();
    const body = (await request.json()) as { url?: string };
    const parsed = parseProductUrl(body.url ?? "");
    const p = parsed && db.list().find((x) => x.store === parsed.store && x.externalId === parsed.externalId);
    return p
      ? HttpResponse.json({ id: p.id })
      : HttpResponse.json({ error: "Fără server, poți deschide doar produsele pe care le urmărești." }, { status: 422 });
  })),

  http.post("/api/products/:id/refresh", guarded(async ({ params }) => {
    await fast();
    const p = db.refresh(String(params.id));
    return p ? HttpResponse.json(p, { status: 202 }) : new HttpResponse(null, { status: 404 });
  })),

  http.delete("/api/products/:id", guarded(async ({ params }) => {
    await fast();
    db.remove(String(params.id));
    return new HttpResponse(null, { status: 204 });
  })),

  http.get("/api/watches", guarded(async () => {
    await fast();
    return HttpResponse.json(db.watches());
  })),

  http.put("/api/watches", guarded(async ({ request }) => {
    await fast();
    const body = UpsertWatchInput.safeParse(await request.json());
    if (!body.success) return HttpResponse.json({ error: "Alertă invalidă." }, { status: 422 });
    return HttpResponse.json(db.upsertWatch(body.data));
  })),

  http.patch("/api/watches/:id", guarded(async ({ params, request }) => {
    await fast();
    const { active } = (await request.json()) as { active: boolean };
    const w = db.setWatchActive(String(params.id), Boolean(active));
    return w ? HttpResponse.json(w) : new HttpResponse(null, { status: 404 });
  })),

  http.delete("/api/watches/:id", guarded(async ({ params }) => {
    await fast();
    db.removeWatch(String(params.id));
    return new HttpResponse(null, { status: 204 });
  })),

  http.get("/api/channels/telegram", guarded(async () => {
    await fast();
    return HttpResponse.json(db.telegram());
  })),

  http.post("/api/channels/telegram/link", guarded(async () => {
    await fast();
    return HttpResponse.json(db.telegramLink());
  })),

  http.post("/api/channels/telegram/confirm", guarded(async () => {
    await delay(600);
    return HttpResponse.json(db.telegramConfirm());
  })),

  http.post("/api/channels/telegram/unlink", guarded(async () => {
    await fast();
    return HttpResponse.json(db.telegramUnlink());
  })),
];
