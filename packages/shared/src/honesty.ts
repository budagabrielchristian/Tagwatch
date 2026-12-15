import { addDays } from "./days";
import type { PricePoint, StoreHonesty, VerdictCode } from "./schemas";
import { computeVerdict } from "./verdict";

/**
 * Scorul de sinceritate al unui magazin: cum au ieșit reducerile lui la verificarea noastră, cât de des schimbă prețul
 * și cât au scăzut de fapt prețurile când a anunțat o reducere. Totul din istoricul produselor urmărite, nimic estimat.
 */
export const HONESTY = {
  /** Reducerile care au început în ultimul an. */
  windowDays: 365,
  /** Sub atâtea reduceri verificate nu dăm un procent: ar fi întâmplare, nu un tipar. */
  minChecked: 10,
  /** Ritmul schimbărilor de preț se socotește doar pe produsele urmărite cel puțin atâtea zile. */
  minTrackedDays: 30,
} as const;

/** Ce aflăm dintr-un singur produs. */
export interface ProductHonesty {
  /** Verdictul fiecărei reduceri, din prima ei zi. */
  verdicts: { code: VerdictCode; advertisedPct: number; realPct: number | null }[];
  /** De câte ori s-a schimbat prețul (zile la rând cu prețuri diferite). */
  changes: number;
  /** Zile cu preț, în fereastra de un an. */
  trackedDays: number;
  /** Zile cu preț tăiat afișat, din cele de mai sus. */
  discountedDays: number;
}

const discounted = (p: PricePoint) => p.priceBani != null && p.listPriceBani != null && p.priceBani < p.listPriceBani;

/**
 * O reducere începe în ziua în care apare prețul tăiat și ziua dinainte nu-l avea (sau n-o știm). Verdictul ei e cel din
 * prima zi: atunci se compară cu cele 30 de zile dinainte, cum cere legea.
 */
export function productHonesty(history: PricePoint[], today: string): ProductHonesty {
  const from = addDays(today, -HONESTY.windowDays);
  const byDay = new Map(history.map((p) => [p.day, p]));
  const inWindow = history.filter((p) => p.day >= from && p.day <= today).sort((a, b) => a.day.localeCompare(b.day));
  const verdicts: ProductHonesty["verdicts"] = [];
  let changes = 0;
  let trackedDays = 0;
  let discountedDays = 0;
  let lastPrice: number | null = null;
  let lastDay: string | null = null;

  for (const p of inWindow) {
    if (p.priceBani == null) continue;
    trackedDays++;
    if (discounted(p)) {
      discountedDays++;
      const prev = byDay.get(addDays(p.day, -1));
      if (!prev || !discounted(prev)) {
        const v = computeVerdict(history, p.day);
        if (v) verdicts.push({ code: v.code, advertisedPct: v.advertisedPct, realPct: v.realPct });
      }
    }
    // O schimbare se numără doar între zile la rând: după o pauză (fără stoc, necitit) n-o putem data.
    if (lastPrice != null && lastDay === addDays(p.day, -1) && p.priceBani !== lastPrice) changes++;
    lastPrice = p.priceBani;
    lastDay = p.day;
  }
  return { verdicts, changes, trackedDays, discountedDays };
}

const share = (part: number, whole: number) => (whole ? part / whole : null);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Adună produsele unui magazin într-un scor. Fără destule reduceri verificate, procentul rămâne null. */
export function storeHonesty(store: StoreHonesty["store"], items: ProductHonesty[], computedAt: string): StoreHonesty {
  const all = items.flatMap((i) => i.verdicts);
  const checked = all.filter((v) => v.code !== "DATE_INSUFICIENTE");
  const count = (code: VerdictCode) => all.filter((v) => v.code === code).length;
  const enough = checked.length >= HONESTY.minChecked;
  const steady = items.filter((i) => i.trackedDays >= HONESTY.minTrackedDays);
  const steadyDays = steady.reduce((a, i) => a + i.trackedDays, 0);
  const trackedDays = items.reduce((a, i) => a + i.trackedDays, 0);

  return {
    store,
    computedAt,
    products: items.filter((i) => i.trackedDays > 0).length,
    trackedDays,
    discounts: all.length,
    checked: checked.length,
    counts: {
      REALA: count("REALA"),
      EXAGERATA: count("EXAGERATA"),
      UMFLATA: count("UMFLATA"),
      FALSA: count("FALSA"),
      DATE_INSUFICIENTE: count("DATE_INSUFICIENTE"),
    },
    realShare: enough ? share(count("REALA"), checked.length) : null,
    avgAdvertisedPct: enough ? mean(checked.map((v) => v.advertisedPct)) : null,
    avgRealPct: enough ? mean(checked.map((v) => v.realPct ?? 0)) : null,
    changesPer30: steady.length ? (steady.reduce((a, i) => a + i.changes, 0) / steadyDays) * 30 : null,
    discountedShare: share(
      items.reduce((a, i) => a + i.discountedDays, 0),
      trackedDays,
    ),
  };
}
