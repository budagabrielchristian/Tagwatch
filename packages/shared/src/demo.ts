import { addDays } from "./days";
import type { Currency, PricePoint, StoreCode, VerdictCode } from "./schemas";

/**
 * Serii de preț sintetice, cu verdictul cunoscut dinainte, fără mărci reale. Sunt teste pentru detector
 * (vezi apps/web/src/test/scenarios.test.ts) și datele modului fără server (`npm run dev:mock`); pe site nu apar.
 */

/** Un interval de zile (față de azi, inclusiv) cu un preț constant. */
interface Segment {
  from: number;
  to: number;
  price: number;
  list?: number;
}

export interface Scenario {
  key: string;
  store: StoreCode;
  title: string;
  url: string;
  externalId: string;
  currency: Currency;
  days: number;
  segments: Segment[];
  /** Fără stoc de la această zi (față de azi) încolo. */
  outOfStockFrom?: number;
  /** Cu câte zile în urmă a fost adăugat produsul (pentru ordinea din listă). */
  addedDaysAgo: number;
  /** Verdictul pe care trebuie să-l dea detectorul. */
  expected: VerdictCode | null;
  /** Magazinul nu ne-a răspuns la ultima verificare, sau produsul a fost scos de pe site. */
  state?: "blocked" | "gone";
  /** Magazinul nu spune stocul (JYSK). */
  stockUnknown?: boolean;
  /** Fără poză demonstrativă, ca majoritatea produselor reale (nu păstrăm pozele magazinelor). */
  noPhoto?: boolean;
}

export const SCENARIOS: Scenario[] = [
  {
    key: "headphones",
    store: "forit",
    title: "Căști over-ear închise, cupe din lemn, pernițe din piele",
    url: "https://www.forit.ro/casti-over-ear-cupe-lemn-demo-bp900101",
    externalId: "900101",
    currency: "RON",
    days: 200,
    segments: [
      { from: -199, to: -121, price: 159999 },
      { from: -120, to: -114, price: 149999, list: 159999 },
      { from: -113, to: -3, price: 159999 },
      { from: -2, to: 0, price: 124999, list: 159999 },
    ],
    addedDaysAgo: 199,
    expected: "REALA",
  },
  {
    key: "tv",
    store: "altex",
    title: "Televizor 43 inch, 4K, Smart TV, cu suport de masă",
    url: "https://altex.ro/televizor-qled-55-demo/cpd/DEMOTV55/",
    externalId: "DEMOTV55",
    currency: "RON",
    days: 200,
    segments: [
      { from: -199, to: -46, price: 299900 },
      { from: -45, to: -3, price: 369900 },
      { from: -2, to: 0, price: 299900, list: 369900 },
    ],
    addedDaysAgo: 199,
    expected: "UMFLATA",
  },
  {
    key: "laptop",
    store: "carrefour",
    title: "Tabletă 13 inch, 16 GB RAM, SSD 512 GB, cu tastatură detașabilă",
    url: "https://carrefour.ro/produse/tableta-13-inch-16-gb-demo-90000215",
    externalId: "90000215",
    currency: "RON",
    days: 200,
    segments: [
      { from: -199, to: -15, price: 399900 },
      { from: -14, to: -3, price: 459900 },
      { from: -2, to: 0, price: 399900, list: 459900 },
    ],
    addedDaysAgo: 150,
    expected: "FALSA",
  },
  {
    key: "robot",
    store: "altex",
    title: "Robot de aspirare cu navigație laser și stație de încărcare",
    url: "https://altex.ro/robot-aspirare-mop-demo/cpd/DEMORB02/",
    externalId: "DEMORB02",
    currency: "RON",
    days: 200,
    segments: [
      { from: -199, to: -61, price: 149999 },
      { from: -60, to: -40, price: 139999 },
      { from: -39, to: -3, price: 149999 },
      { from: -2, to: 0, price: 134999, list: 249999 },
    ],
    addedDaysAgo: 120,
    expected: "EXAGERATA",
  },
  {
    key: "watch",
    store: "forit",
    title: "Ceas inteligent cu ecran color, puls și 10 zile autonomie",
    url: "https://www.forit.ro/ceas-inteligent-ecran-color-demo-bp900303",
    externalId: "900303",
    currency: "RON",
    days: 12,
    segments: [
      { from: -11, to: -3, price: 89999 },
      { from: -2, to: 0, price: 74999, list: 99999 },
    ],
    addedDaysAgo: 11,
    expected: "DATE_INSUFICIENTE",
  },
  {
    key: "ereader",
    store: "amazon",
    title: "E-reader 7 inch, iluminare reglabilă, rezistent la apă",
    url: "https://www.amazon.de/dp/B0DEMO0001",
    externalId: "B0DEMO0001",
    currency: "EUR",
    days: 200,
    segments: [
      { from: -199, to: -21, price: 17999 },
      { from: -20, to: 0, price: 16999 },
    ],
    addedDaysAgo: 90,
    expected: null,
  },
  {
    key: "blocks",
    store: "altex",
    title: "Set de construcție cu 120 de piese mari, pentru copii",
    url: "https://altex.ro/set-constructie-tehnic-demo/cpd/DEMOBL04/",
    externalId: "DEMOBL04",
    currency: "RON",
    days: 150,
    segments: [
      { from: -149, to: -1, price: 64999 },
      { from: 0, to: 0, price: 56999 },
    ],
    addedDaysAgo: 60,
    expected: null,
    state: "blocked",
  },
  {
    key: "stickvac",
    store: "carrefour",
    title: "Aspirator vertical fără fir, 60 de minute autonomie",
    url: "https://carrefour.ro/produse/aspirator-vertical-fara-fir-demo-90000505",
    externalId: "90000505",
    currency: "RON",
    days: 180,
    segments: [{ from: -179, to: 0, price: 219900 }],
    outOfStockFrom: -4,
    addedDaysAgo: 30,
    expected: null,
  },
  {
    key: "pillow",
    store: "jysk",
    title: "Pernă din puf sintetic 50x70, fermitate medie",
    url: "https://jysk.ro/dormitor/perne/perna-puf-sintetic-demo-50x70",
    externalId: "perna-puf-sintetic-demo-50x70",
    currency: "RON",
    days: 75,
    segments: [
      { from: -74, to: -31, price: 5999 },
      { from: -30, to: 0, price: 4999 },
    ],
    addedDaysAgo: 74,
    expected: null,
    stockUnknown: true,
    noPhoto: true,
  },
  {
    key: "boardgame",
    store: "elefant",
    title: "Joc de societate cu cărți, 2–6 jucători",
    url: "https://www.elefant.ro/joc-de-societate-carti-demo_3e6a9c42-7d3f-4b5a-9c8e-4d9f0a1b2c33",
    externalId: "3e6a9c42-7d3f-4b5a-9c8e-4d9f0a1b2c33",
    currency: "RON",
    days: 100,
    segments: [{ from: -99, to: -6, price: 11999 }],
    // Scos de pe site acum 5 zile: de atunci nu mai are preț.
    outOfStockFrom: -5,
    addedDaysAgo: 99,
    expected: null,
    state: "gone",
    noPhoto: true,
  },
];

/** Construiește istoricul zilnic al unui scenariu, terminat azi. */
export function buildHistory(s: Pick<Scenario, "days" | "segments" | "outOfStockFrom">, today: string): PricePoint[] {
  const out: PricePoint[] = [];
  for (let off = -(s.days - 1); off <= 0; off++) {
    const seg = s.segments.find((g) => off >= g.from && off <= g.to);
    const oos = s.outOfStockFrom != null && off >= s.outOfStockFrom;
    out.push({
      day: addDays(today, off),
      priceBani: oos || !seg ? null : seg.price,
      listPriceBani: oos || !seg ? null : (seg.list ?? null),
    });
  }
  return out;
}
