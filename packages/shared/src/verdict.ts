import { addDays, eachDay } from "./days";
import type { PricePoint, Verdict } from "./schemas";

/** Pragurile detectorului. Se calibrează pe date reale (vezi PLAN.md, secțiunea 5). */
export const VERDICT_THRESHOLDS = {
  /** Acoperirea minimă a celor 30 de zile dinainte de reducere. */
  coverage30: 0.7,
  /** Acoperirea minimă a ferestrei de bază (31–90 de zile înainte de reducere). */
  coverageBase: 0.5,
  /** Sub minimul pe 30 de zile cu cel puțin 1%, altfel reducerea e falsă. */
  belowMin30: 0.99,
  /** Prețul a urcat cu cel puțin 10% peste normal în cele 30 de zile dinainte. */
  inflated: 1.1,
  /** Sub 3% reducere reală înseamnă „doar a revenit la normal”. */
  realFloor: 0.03,
  /** Procentul anunțat e de peste două ori cel real. */
  exaggeration: 2,
  /** O „reducere” afișată mai mult de atât nu mai e o campanie; comparăm cu ce era înainte de plafon. */
  maxCampaignDays: 60,
} as const;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

const isDiscounted = (p: PricePoint | undefined): p is PricePoint =>
  !!p && p.priceBani != null && p.listPriceBani != null && p.priceBani < p.listPriceBani;

/**
 * Evaluează reducerea anunțată azi. Întoarce null când magazinul nu anunță nicio reducere.
 *
 * Ferestrele se calculează față de prima zi a reducerii (nu față de azi), cum cere directiva
 * Omnibus: „cel mai mic preț din cele 30 de zile dinaintea reducerii”.
 */
export function computeVerdict(history: PricePoint[], today: string): Verdict | null {
  const t = VERDICT_THRESHOLDS;
  const byDay = new Map(history.map((p) => [p.day, p]));
  const current = byDay.get(today);
  if (!isDiscounted(current)) return null;
  const price = current.priceBani!;
  const list = current.listPriceBani!;

  // Prima zi a campaniei curente: zilele consecutive cu preț tăiat, mergând înapoi de azi.
  let since = today;
  for (let i = 0; i < t.maxCampaignDays; i++) {
    const prev = byDay.get(addDays(since, -1));
    if (!isDiscounted(prev)) break;
    since = prev.day;
  }

  const pricesIn = (from: string, to: string) =>
    eachDay(from, to)
      .map((d) => byDay.get(d)?.priceBani)
      .filter((p): p is number => p != null);

  const before30 = pricesIn(addDays(since, -30), addDays(since, -1));
  const base = pricesIn(addDays(since, -90), addDays(since, -31));
  const last90 = pricesIn(addDays(today, -90), addDays(today, -1));

  const advertisedPct = 1 - price / list;
  const listPriceSeenDays = last90.filter((p) => p >= list * t.belowMin30).length;
  const trackedDays = history.filter((p) => p.day <= today && p.priceBani != null).length;

  if (before30.length / 30 < t.coverage30 || base.length / 60 < t.coverageBase) {
    return {
      code: "DATE_INSUFICIENTE",
      since,
      advertisedPct,
      realPct: null,
      min30Bani: before30.length ? Math.min(...before30) : null,
      normalBani: null,
      listPriceSeenDays,
      trackedDays,
    };
  }

  const min30 = Math.min(...before30);
  const peak30 = Math.max(...before30);
  const normal = Math.round(median(base));
  const realPct = 1 - price / normal;

  let code: Verdict["code"];
  if (price >= min30 * t.belowMin30) code = "FALSA";
  else if (peak30 >= normal * t.inflated && realPct < t.realFloor) code = "UMFLATA";
  else if (advertisedPct > t.exaggeration * Math.max(realPct, 0)) code = "EXAGERATA";
  else code = "REALA";

  return {
    code,
    since,
    advertisedPct,
    realPct,
    min30Bani: min30,
    normalBani: normal,
    listPriceSeenDays,
    trackedDays,
  };
}
