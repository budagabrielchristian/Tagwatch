import {
  addDays,
  SIMPLE_STORES,
  type SimpleStoreCode,
  computeVerdict,
  parseProductUrl,
  titleFromUrl,
  todayIso,
  type PricePoint,
  type ProductDetail,
  type ProductSummary,
  type ScrapeState,
  StoreCode,
  STORE_DATA,
  variantLabel,
  type StoreOffer,
  type TelegramChannel,
  type UpsertWatchInput,
  type UserStats,
  type Watch,
} from "@tagwatch/shared";
import { catalogByUrl, catalogRead } from "./catalog";
import { buildHistory, SCENARIOS } from "@tagwatch/shared/demo";

/** Baza de date simulată, în memorie, cu modificările utilizatorului salvate în localStorage. */

interface StoredProduct {
  id: string;
  store: ProductDetail["store"];
  externalId: string;
  url: string;
  title: string;
  currency: ProductDetail["currency"];
  history: PricePoint[];
  scrape: ScrapeState;
  lastCheckedAt: string | null;
  addedAt: string;
  imageUrl?: string | null;
  /** Mărimea urmărită („mărimea 38”). */
  variant?: string | null;
  /** Magazinul nu spune stocul (JYSK): afișăm „Nu există date”. */
  stockUnknown?: boolean;
}

interface Persisted {
  added: StoredProduct[];
  removed: string[];
  watches: Watch[];
  telegram: Omit<TelegramChannel, "available">;
}

const KEY = "tagwatch:mock-db:v1";
const today = todayIso();
const nowIso = () => new Date().toISOString();

function seedWatches(): Watch[] {
  const t = new Date(Date.now() - 86400e3 * 20).toISOString();
  return [
    { id: "w-demo-1", productId: "demo-headphones", rule: { kind: "any_drop" }, minDropPct: null, active: true, createdAt: t },
    { id: "w-demo-2", productId: "demo-blocks", rule: { kind: "below", targetBani: 59999 }, minDropPct: null, active: true, createdAt: t },
    { id: "w-demo-3", productId: "demo-stickvac", rule: { kind: "restock" }, minDropPct: null, active: true, createdAt: t },
  ];
}

const seeded: StoredProduct[] = SCENARIOS.map((s) => ({
  id: `demo-${s.key}`,
  store: s.store,
  externalId: s.externalId,
  url: s.url,
  title: s.title,
  currency: s.currency,
  history: buildHistory(s, today),
  scrape: s.state ?? "done",
  lastCheckedAt: new Date(Date.now() - (5 + s.key.length * 7) * 60e3).toISOString(),
  addedAt: new Date(Date.now() - s.addedDaysAgo * 86400e3).toISOString(),
  imageUrl: s.noPhoto ? null : `/demo/${s.key}-640.webp`,
  stockUnknown: s.stockUnknown,
}));

/**
 * Când reîncercăm un magazin care ne-a blocat: scraper-ul face o pauză de 30 de minute.
 * Simulat ca următoarea jumătate de oră fixă, ca ora afișată să fie mereu în viitor.
 */
const nextRetry = () => new Date(Math.ceil((Date.now() + 1000) / 1800e3) * 1800e3).toISOString();

/** Contul demo are produsele demonstrative; un cont nou pornește cu lista goală. */
export const DEMO_USER_ID = "u-demo";

const keyFor = (userId: string) => (userId === DEMO_USER_ID ? KEY : `${KEY}:${userId}`);

function load(userId: string): Persisted {
  try {
    const raw = localStorage.getItem(keyFor(userId));
    if (raw) {
      const saved = JSON.parse(raw) as Persisted;
      // Produsele din magazinele scoase din aplicație (eMAG cere acord) nu mai pot fi verificate.
      saved.added = saved.added.filter((p) => StoreCode.options.includes(p.store));
      return saved;
    }
  } catch {
    /* pornim de la zero */
  }
  const telegram = { linked: false, code: null };
  return userId === DEMO_USER_ID
    ? { added: [], removed: [], watches: seedWatches(), telegram }
    : { added: [], removed: seeded.map((p) => p.id), watches: [], telegram };
}

/** Lista de produse e a utilizatorului conectat; fără sesiune, o stare goală care nu se salvează. */
let userId: string | null = null;
let state: Persisted = { added: [], removed: seeded.map((p) => p.id), watches: [], telegram: { linked: false, code: null } };

export function switchUser(id: string | null) {
  userId = id;
  state = id ? load(id) : { added: [], removed: seeded.map((p) => p.id), watches: [], telegram: { linked: false, code: null } };
}

/** Șterge tot ce ține de un cont (la ștergerea contului). */
export function dropUserData(id: string) {
  try {
    localStorage.removeItem(keyFor(id));
  } catch {
    /* nimic de șters */
  }
}

function save() {
  if (!userId) return;
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify(state));
  } catch {
    /* fără stocare, modificările țin până la reîncărcare */
  }
}



function all(): StoredProduct[] {
  return [...state.added, ...seeded.filter((p) => !state.removed.includes(p.id))];
}

function find(id: string): StoredProduct | undefined {
  return all().find((p) => p.id === id);
}

function summarize(p: StoredProduct): ProductSummary {
  const h = p.history;
  const last = h.at(-1);
  const priceBani = last?.priceBani ?? null;
  const prev30 = h
    .filter((d) => d.day >= addDays(today, -30) && d.day <= addDays(today, -1))
    .map((d) => d.priceBani)
    .filter((v): v is number => v != null);
  return {
    id: p.id,
    store: p.store,
    externalId: p.externalId,
    url: p.url,
    title: p.title,
    currency: p.currency,
    priceBani,
    listPriceBani: last?.listPriceBani ?? null,
    previousPriceBani: h.at(-2)?.priceBani ?? null,
    lastPriceBani: priceBani == null ? (h.findLast((d) => d.priceBani != null)?.priceBani ?? null) : null,
    inStock: p.scrape === "gone" ? false : p.stockUnknown ? null : priceBani != null,
    min30Bani: prev30.length ? Math.min(...prev30) : null,
    spark: h.slice(-30).map((d) => d.priceBani),
    verdict: computeVerdict(h, today),
    watching: state.watches.some((w) => w.productId === p.id && w.active),
    scrape: p.scrape,
    lastCheckedAt: p.lastCheckedAt,
    retryAt: p.scrape === "blocked" ? nextRetry() : null,
    addedAt: p.addedAt,
    imageUrl: p.imageUrl ?? null,
    variant: p.variant ?? null,
  };
}

/**
 * Celelalte magazine unde se vinde același fel de produs. Amazon e în euro, deci nu se compară cu lei.
 * Până pornește backend-ul, ofertele lor sunt simulate, stabile pentru fiecare produs.
 */
const PEERS: Record<StoreCode, StoreCode[]> = {
  altex: ["forit", "carrefour"],
  forit: ["altex", "carrefour"],
  carrefour: ["altex", "forit"],
  elefant: ["carrefour"],
  aboutyou: ["epantofi"],
  epantofi: ["aboutyou"],
  notino: [],
  jysk: [],
  ozone: ["forit"],
  f64: [],
  mobexpert: ["jysk"],
  amazon: [],
  ...(Object.fromEntries(SIMPLE_STORES.map((s): [string, StoreCode[]] => [s.code, []])) as Record<SimpleStoreCode, StoreCode[]>),
};

const DEMO_HOST: Record<StoreCode, string> = {
  altex: "altex.ro",
  amazon: "www.amazon.de",
  forit: "www.forit.ro",
  carrefour: "carrefour.ro",
  elefant: "www.elefant.ro",
  notino: "www.notino.ro",
  aboutyou: "www.aboutyou.ro",
  epantofi: "epantofi.ro",
  jysk: "jysk.ro",
  ozone: "www.ozone.ro",
  f64: "www.f64.ro",
  mobexpert: "mobexpert.ro",
  ...(Object.fromEntries(SIMPLE_STORES.map((s) => [s.code, new URL(s.origin).host])) as Record<SimpleStoreCode, string>),
};

const offerState = (scrape: ScrapeState): StoreOffer["state"] =>
  scrape === "blocked" ? "blocked" : scrape === "gone" ? "gone" : "ok";

/** Un număr stabil din text, ca ofertele simulate să nu se schimbe la fiecare încărcare. */
function hash(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function offersFor(p: StoredProduct, s: ProductSummary): StoreOffer[] {
  const own: StoreOffer = {
    store: p.store,
    url: p.url,
    priceBani: s.priceBani,
    lastPriceBani: s.lastPriceBani,
    currency: p.currency,
    inStock: s.inStock,
    lastCheckedAt: p.lastCheckedAt,
    state: offerState(p.scrape),
    retryAt: s.retryAt,
    tracked: true,
  };
  // Prețul de referință pentru celelalte magazine: prețul de azi sau, fără stoc, ultimul cunoscut.
  const base =
    s.priceBani ??
    [...p.history].reverse().find((d) => d.priceBani != null)?.priceBani ??
    catalogRead(p.store, p.externalId)?.priceBani ??
    null;
  if (base == null || p.scrape === "queued" || p.scrape === "fetching" || p.scrape === "failed") return [own];

  const others = PEERS[p.store].flatMap((store): StoreOffer[] => {
    const h = hash(`${p.externalId}:${store}`);
    if (h % 5 === 0) return []; // nu-l vinde
    const url = `https://${DEMO_HOST[store]}/demo/${p.externalId.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    const checked = new Date(Date.now() - (20 + (h % 300)) * 60e3).toISOString();
    // Altex adesea nu ne răspunde: oferta lui rămâne fără date până la următoarea încercare.
    if (store === "altex" && h % 2 === 0) {
      return [{ store, url, priceBani: null, currency: p.currency, inStock: null, lastCheckedAt: checked, state: "blocked", retryAt: nextRetry(), tracked: false }];
    }
    const inStock = STORE_DATA[store].stock ? h % 7 !== 0 : null;
    // Între −9% și +12% față de prețul urmărit, rotunjit ca un preț de raft: 3.089 lei, 249,99 lei.
    const factor = 0.91 + ((h >>> 8) % 22) / 100;
    const raw = base * factor;
    const priceBani = raw >= 100000 ? Math.round(raw / 1000) * 1000 - 100 : Math.max(99, Math.round(raw / 100) * 100 - 1);
    return [{
      store,
      url,
      priceBani: inStock === false ? null : priceBani,
      lastPriceBani: inStock === false ? priceBani : null,
      currency: p.currency,
      inStock,
      lastCheckedAt: checked,
      state: "ok",
      retryAt: null,
      tracked: false,
    }];
  });
  return [own, ...others];
}

/** Produsele demonstrative pe care le vede oricine, și fără cont: câte unul din fiecare verdict. */
const SHOWCASE = ["demo-headphones", "demo-tv", "demo-laptop", "demo-robot"];

export const db = {
  showcase(): ProductSummary[] {
    return seeded.filter((p) => SHOWCASE.includes(p.id)).map((p) => ({ ...summarize(p), watching: false }));
  },

  /** Detaliul unui produs din vitrină, pentru vizitatori. */
  showcaseDetail(id: string): ProductDetail | null {
    const p = SHOWCASE.includes(id) ? seeded.find((x) => x.id === id) : undefined;
    if (!p) return null;
    const s = { ...summarize(p), watching: false };
    return { ...s, history: p.history, offers: offersFor(p, s) };
  },

  /** Cifrele din profil, calculate din produsele utilizatorului. */
  stats(): UserStats {
    const items = all().map(summarize);
    const checked = items.filter((p) => p.verdict && p.verdict.code !== "DATE_INSUFICIENTE");
    const savings = new Map<ProductSummary["currency"], number>();
    for (const p of checked) {
      const v = p.verdict!;
      if (v.code === "REALA" && v.normalBani != null && p.priceBani != null && v.normalBani > p.priceBani) {
        savings.set(p.currency, (savings.get(p.currency) ?? 0) + v.normalBani - p.priceBani);
      }
    }
    return {
      tracked: items.length,
      activeAlerts: this.watches().filter((w) => w.active).length,
      discountsChecked: checked.length,
      misleadingCaught: checked.filter((p) => p.verdict!.code !== "REALA").length,
      realSavings: [...savings].map(([currency, bani]) => ({ currency, bani })),
    };
  },

  /** Exportul datelor contului (GDPR): produsele, istoricul și alertele. */
  exportData() {
    return { products: all().map((p) => ({ ...summarize(p), history: p.history })), watches: state.watches };
  },

  list(): ProductSummary[] {
    return all()
      .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
      .map(summarize);
  },

  get(id: string): ProductDetail | null {
    const p = find(id);
    if (!p) return null;
    const s = summarize(p);
    return { ...s, history: p.history, offers: offersFor(p, s) };
  },

  /** Adaugă un produs și simulează verificarea în fundal: în coadă → se citește → gata. */
  add(
    rawUrl: string,
    extra: { title?: string; imageUrl?: string | null; variant?: string } = {},
  ): { product: ProductSummary } | { error: string; existingId?: string } {
    const parsed = parseProductUrl(rawUrl);
    if (!parsed) {
      return { error: "Linkul nu pare o pagină de produs dintr-un magazin pe care îl putem verifica." };
    }
    // Un produs cu mărimi se urmărește pe mărime: prețul și stocul diferă de la una la alta.
    const known = catalogByUrl(parsed.store, parsed.externalId);
    const read = catalogRead(parsed.store, parsed.externalId, extra.variant);
    if (known?.variants?.length && !read?.variant) {
      return { error: "Alege mărimea pe care o vrei." };
    }
    const existing = all().find((p) => p.store === parsed.store && p.externalId === parsed.externalId);
    if (existing) {
      return { error: existing.variant ? "Urmărești deja mărimea asta." : "Urmărești deja produsul ăsta.", existingId: existing.id };
    }
    const p: StoredProduct = {
      id: `p-${Date.now().toString(36)}`,
      store: parsed.store,
      externalId: parsed.externalId,
      url: parsed.canonicalUrl,
      title: extra.title ?? titleFromUrl(rawUrl) ?? "Produs nou",
      currency: parsed.store === "amazon" ? "EUR" : "RON",
      imageUrl: extra.imageUrl ?? null,
      variant: read?.variant ?? (extra.variant ? variantLabel(extra.variant, known?.category ?? null) : null),
      stockUnknown: !STORE_DATA[parsed.store].stock,
      history: [],
      scrape: "queued",
      lastCheckedAt: null,
      addedAt: nowIso(),
    };
    state.added.unshift(p);
    save();

    setTimeout(() => {
      p.scrape = "fetching";
      save();
    }, 700);
    setTimeout(() => {
      // Prima citire: un singur punct de istoric. Dacă magazinul afișează o reducere,
      // detectorul răspunde cinstit „Date insuficiente”.
      const seed = [...p.externalId].reduce((a, c) => a + c.charCodeAt(0), 0);
      const price = read?.priceBani ?? (199 + ((seed * 7919) % 2800)) * 100 - 1;
      const discounted = seed % 2 === 0;
      // O mărime epuizată: fără preț azi, ca la un produs fără stoc. Alerta „revine în stoc” are sens.
      const inStock = read ? read.inStock !== false : true;
      const list = read ? read.listPriceBani : discounted ? Math.round((price * 1.25) / 10000) * 10000 - 1 : null;
      p.history = [
        {
          day: today,
          priceBani: inStock ? price : null,
          listPriceBani: inStock && STORE_DATA[p.store].listPrice ? list : null,
        },
      ];
      p.scrape = "done";
      p.lastCheckedAt = nowIso();
      save();
    }, 2300);

    return { product: summarize(p) };
  },

  refresh(id: string): ProductSummary | null {
    const p = find(id);
    if (!p) return null;
    // Un magazin care ne-a blocat se reîncearcă singur la ora stabilită; un produs scos de pe site nu mai are ce verifica.
    if (p.scrape === "blocked" || p.scrape === "gone") return summarize(p);
    p.scrape = "queued";
    setTimeout(() => (p.scrape = "fetching"), 400);
    setTimeout(() => {
      p.scrape = "done";
      p.lastCheckedAt = nowIso();
      save();
    }, 1600);
    return summarize(p);
  },

  remove(id: string): boolean {
    const before = all().length;
    state.added = state.added.filter((p) => p.id !== id);
    if (id.startsWith("demo-") && !state.removed.includes(id)) state.removed.push(id);
    state.watches = state.watches.filter((w) => w.productId !== id);
    save();
    return all().length < before;
  },

  watches(): Watch[] {
    const ids = new Set(all().map((p) => p.id));
    return state.watches.filter((w) => ids.has(w.productId));
  },

  /** Câte o alertă pe produs: o creează sau o înlocuiește. */
  upsertWatch(input: UpsertWatchInput): Watch {
    const existing = state.watches.find((w) => w.productId === input.productId);
    const watch: Watch = {
      id: existing?.id ?? `w-${Date.now().toString(36)}`,
      productId: input.productId,
      rule: input.rule,
      minDropPct: input.minDropPct,
      active: true,
      createdAt: existing?.createdAt ?? nowIso(),
    };
    state.watches = [watch, ...state.watches.filter((w) => w.productId !== input.productId)];
    save();
    return watch;
  },

  setWatchActive(id: string, active: boolean): Watch | null {
    const w = state.watches.find((x) => x.id === id);
    if (!w) return null;
    w.active = active;
    save();
    return w;
  },

  removeWatch(id: string): void {
    state.watches = state.watches.filter((w) => w.id !== id);
    save();
  },

  telegram(): TelegramChannel {
    return { ...state.telegram, available: true };
  },

  telegramLink(): TelegramChannel {
    state.telegram = { linked: false, code: `TW-${Math.floor(1000 + Math.random() * 9000)}` };
    save();
    return { ...state.telegram, available: true };
  },

  telegramConfirm(): TelegramChannel {
    if (state.telegram.code) state.telegram = { linked: true, code: null };
    save();
    return { ...state.telegram, available: true };
  },

  telegramUnlink(): TelegramChannel {
    state.telegram = { linked: false, code: null };
    save();
    return { ...state.telegram, available: true };
  },
};
