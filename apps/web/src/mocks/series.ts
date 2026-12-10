import { addDays, type Currency, type PricePoint, type StoreCode, type VerdictCode } from "@tagwatch/shared";

/**
 * Serii de preț sintetice, cu verdictul cunoscut dinainte. Sunt date demonstrative, fără mărci reale,
 * și servesc și ca teste pentru detector (vezi src/test/scenarios.test.ts).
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
}

export const SCENARIOS: Scenario[] = [
  {
    key: "headphones",
    store: "emag",
    title: "Căști over-ear închise, cupe din lemn, pernițe din piele",
    url: "https://www.emag.ro/casti-wireless-over-ear-anc-demo/pd/DEMOHP01/",
    externalId: "DEMOHP01",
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
    store: "emag",
    title: "Tabletă 13 inch, 16 GB RAM, SSD 512 GB, cu tastatură detașabilă",
    url: "https://www.emag.ro/laptop-15-6-16gb-1tb-demo/pd/DEMOLP15/",
    externalId: "DEMOLP15",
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
    store: "emag",
    title: "Ceas inteligent cu ecran color, puls și 10 zile autonomie",
    url: "https://www.emag.ro/smartwatch-gps-demo/pd/DEMOSW03/",
    externalId: "DEMOSW03",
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
  },
  {
    key: "stickvac",
    store: "emag",
    title: "Aspirator vertical fără fir, 60 de minute autonomie",
    url: "https://www.emag.ro/aspirator-vertical-fara-fir-demo/pd/DEMOAV05/",
    externalId: "DEMOAV05",
    currency: "RON",
    days: 180,
    segments: [{ from: -179, to: 0, price: 219900 }],
    outOfStockFrom: -4,
    addedDaysAgo: 30,
    expected: null,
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
