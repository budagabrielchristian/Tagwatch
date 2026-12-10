import type { ProductSummary, SearchResult, StoreCode } from "@tagwatch/shared";

/**
 * Catalogul simulat în care caută bara de căutare până pornește backend-ul.
 * Produse demonstrative, fără mărci reale; pozele sunt înlocuitorii din public/demo, pe categorii.
 */
type Item = [store: StoreCode, id: string, title: string, price: number, photo: string | null];

const ITEMS: Item[] = [
  ["emag", "DEMOC101", "Căști over-ear wireless cu anulare a zgomotului, 40 ore autonomie", 649.99, "headphones"],
  ["altex", "DEMOC102", "Căști on-ear pliabile, Bluetooth 5.3, cu microfon", 219.99, "headphones"],
  ["amazon", "B0DEMO0102", "Căști in-ear true wireless cu carcasă de încărcare", 39.99, null],
  ["altex", "DEMOC201", "Televizor 55 inch, 4K, HDR, Smart TV", 2499.99, "tv"],
  ["emag", "DEMOC202", "Televizor 65 inch, OLED, 120 Hz", 6999.99, "tv"],
  ["emag", "DEMOC203", "Televizor 32 inch, HD, Smart TV", 899.99, null],
  ["emag", "DEMOC301", "Laptop 14 inch, 16 GB RAM, SSD 512 GB", 3299.99, null],
  ["altex", "DEMOC302", "Tabletă 11 inch, 8 GB RAM, 256 GB, cu stylus", 1899.99, "laptop"],
  ["emag", "DEMOC401", "Robot de aspirare cu mop și navigație laser", 1599.99, "robot"],
  ["amazon", "B0DEMO0401", "Robot de aspirare compact, 120 de minute autonomie", 189.0, "robot"],
  ["emag", "DEMOC501", "Ceas inteligent cu GPS și ecran AMOLED", 999.99, "watch"],
  ["altex", "DEMOC502", "Brățară de fitness cu puls și oxigen în sânge", 149.99, null],
  ["amazon", "B0DEMO0601", "E-reader 6 inch, iluminare caldă reglabilă", 109.99, "ereader"],
  ["emag", "DEMOC602", "E-reader 10 inch cu stylus pentru notițe", 1799.99, "ereader"],
  ["altex", "DEMOC701", "Set de construcție cu 500 de piese, castel", 299.99, "blocks"],
  ["emag", "DEMOC702", "Set de construcție tehnic, mașină de curse, 1.000 de piese", 749.99, "blocks"],
  ["altex", "DEMOC801", "Aspirator vertical fără fir, 45 de minute autonomie", 1199.99, "stickvac"],
  ["emag", "DEMOC802", "Aspirator de mână fără fir, pentru mașină", 249.99, "stickvac"],
];

const slug = (s: string) =>
  fold(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

function urlFor(store: StoreCode, id: string, title: string): string {
  if (store === "amazon") return `https://www.amazon.de/dp/${id}`;
  if (store === "altex") return `https://altex.ro/${slug(title)}/cpd/${id}/`;
  return `https://www.emag.ro/${slug(title)}/pd/${id}/`;
}

/** Fără diacritice și litere mari, ca „casti” să găsească „Căști”. */
function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export const CATALOG: SearchResult[] = ITEMS.map(([store, id, title, price, photo]) => ({
  store,
  externalId: id,
  url: urlFor(store, id, title),
  title,
  priceBani: Math.round(price * 100),
  currency: store === "amazon" ? "EUR" : "RON",
  imageUrl: photo ? `/demo/${photo}-640.webp` : null,
}));

/** Prețul din catalog, pentru prima citire simulată a unui produs adăugat din căutare. */
export function catalogPrice(store: StoreCode, externalId: string): number | null {
  return CATALOG.find((c) => c.store === store && c.externalId === externalId)?.priceBani ?? null;
}

const STORE_WORDS: Record<StoreCode, string> = { emag: "emag", altex: "altex", amazon: "amazon" };

/** Caută în catalog și în produsele deja urmărite. Toate cuvintele trebuie să apară în titlu sau în numele magazinului. */
export function searchCatalog(q: string, tracked: ProductSummary[]): SearchResult[] {
  const words = fold(q).split(/\s+/).filter((w) => w.length > 0);
  if (words.length === 0 || fold(q).trim().length < 2) return [];
  const fromTracked: SearchResult[] = tracked.map((p) => ({
    store: p.store,
    externalId: p.externalId,
    url: p.url,
    title: p.title,
    priceBani: p.priceBani,
    currency: p.currency,
    imageUrl: p.imageUrl,
  }));
  const seen = new Set<string>();
  return [...fromTracked, ...CATALOG]
    .filter((r) => {
      const key = `${r.store}:${r.externalId}`;
      if (seen.has(key)) return false;
      seen.add(key);
      const hay = `${fold(r.title)} ${STORE_WORDS[r.store]}`;
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => Number(fold(b.title).startsWith(words[0]!)) - Number(fold(a.title).startsWith(words[0]!)))
    .slice(0, 8);
}
