import {
  SIMPLE_STORES,
  variantLabel,
  type SimpleStoreCode,
  type ProductSummary,
  type ProductVariant,
  type SearchResult,
  type StoreCode,
} from "@tagwatch/shared";

/**
 * Catalogul simulat în care caută aplicația până pornește backend-ul: doar magazine pe care le putem citi.
 * Produse demonstrative, fără mărci reale; pozele sunt înlocuitorii din public/demo, pe categorii.
 * În realitate nu păstrăm pozele magazinelor, deci multe produse sunt fără poză, ca aici.
 */
interface Item {
  store: StoreCode;
  id: string;
  title: string;
  price: number;
  category: string;
  color?: string;
  /** Prețul tăiat afișat de magazin, când e o reducere. */
  list?: number;
  photo?: string;
  /** Mărimi ([nume, în stoc]) la același preț, sau variante cu preț propriu ([nume, în stoc, preț]). */
  variants?: [label: string, inStock: boolean, price?: number][];
}

const SHOES: Item["variants"] = [["36", true], ["37", false], ["38", true], ["39", true], ["40", false], ["41", true]];
const CLOTHES: Item["variants"] = [["XS", false], ["S", true], ["M", true], ["L", false], ["XL", true]];
const JEANS: Item["variants"] = [["26", true], ["27", true], ["28", false], ["29", true], ["30", true], ["32", false]];

const ITEMS: Item[] = [
  // Electronice
  { store: "forit", id: "910101", title: "Căști over-ear wireless cu anulare a zgomotului, 40 ore autonomie", price: 649.99, list: 799.99, category: "Căști", color: "negru", photo: "headphones" },
  { store: "altex", id: "DEMOC102", title: "Căști on-ear pliabile, Bluetooth 5.3, cu microfon", price: 219.99, category: "Căști", color: "alb", photo: "headphones" },
  { store: "amazon", id: "B0DEMO0102", title: "Căști in-ear true wireless cu carcasă de încărcare", price: 39.99, category: "Căști", color: "negru" },
  { store: "carrefour", id: "91000103", title: "Căști in-ear cu fir, microfon și buton de volum", price: 49.99, category: "Căști", color: "alb" },
  { store: "altex", id: "DEMOC201", title: "Televizor 55 inch, 4K, HDR, Smart TV", price: 2499.99, list: 2999.99, category: "Televizoare", color: "negru", photo: "tv" },
  { store: "carrefour", id: "91000202", title: "Televizor 65 inch, OLED, 120 Hz", price: 6999.99, category: "Televizoare", color: "negru", photo: "tv" },
  { store: "forit", id: "910203", title: "Televizor 32 inch, HD, Smart TV", price: 899.99, category: "Televizoare", color: "negru" },
  { store: "forit", id: "910301", title: "Laptop 14 inch, 16 GB RAM, SSD 512 GB", price: 3299.99, list: 3699.99, category: "Laptopuri și tablete", color: "argintiu" },
  { store: "altex", id: "DEMOC302", title: "Tabletă 11 inch, 8 GB RAM, 256 GB, cu stylus", price: 1899.99, category: "Laptopuri și tablete", color: "gri", photo: "laptop" },
  { store: "carrefour", id: "91000401", title: "Robot de aspirare cu mop și navigație laser", price: 1599.99, list: 2199.99, category: "Aspiratoare", color: "alb", photo: "robot" },
  { store: "amazon", id: "B0DEMO0401", title: "Robot de aspirare compact, 120 de minute autonomie", price: 189.0, category: "Aspiratoare", color: "negru", photo: "robot" },
  { store: "altex", id: "DEMOC801", title: "Aspirator vertical fără fir, 45 de minute autonomie", price: 1199.99, category: "Aspiratoare", color: "gri", photo: "stickvac" },
  { store: "carrefour", id: "91000802", title: "Aspirator de mână fără fir, pentru mașină", price: 249.99, category: "Aspiratoare", color: "negru", photo: "stickvac" },
  { store: "forit", id: "910501", title: "Ceas inteligent cu GPS și ecran AMOLED", price: 999.99, category: "Ceasuri inteligente", color: "negru", photo: "watch" },
  { store: "altex", id: "DEMOC502", title: "Brățară de fitness cu puls și oxigen în sânge", price: 149.99, list: 199.99, category: "Ceasuri inteligente", color: "roz" },
  { store: "amazon", id: "B0DEMO0601", title: "E-reader 6 inch, iluminare caldă reglabilă", price: 109.99, category: "E-readere", color: "negru", photo: "ereader" },
  // Jucării
  { store: "elefant", id: "1c4e7a20-5b1d-4f3e-9a6c-2b7d8e9f0a11", title: "Set de construcție cu 500 de piese, castel", price: 299.99, category: "Jucării", photo: "blocks" },
  { store: "elefant", id: "2d5f8b31-6c2e-4a4f-8b7d-3c8e9f0a1b22", title: "Joc de societate cu cărți, 2–6 jucători", price: 89.99, list: 119.99, category: "Jucării" },
  { store: "carrefour", id: "91000702", title: "Set de construcție tehnic, mașină de curse, 1.000 de piese", price: 749.99, category: "Jucării", photo: "blocks" },
  // Modă
  { store: "aboutyou", id: "31000101", title: "Sneakers din piele întoarsă", price: 247.92, list: 447.9, category: "Încălțăminte", color: "roz", variants: SHOES },
  { store: "aboutyou", id: "31000111", title: "Sneakers din pânză, talpă albă", price: 179.9, category: "Încălțăminte", color: "alb", variants: SHOES },
  { store: "epantofi", id: "5900000000101", title: "Ghete din piele cu șireturi", price: 459.9, list: 599.9, category: "Încălțăminte", color: "maro", variants: SHOES },
  { store: "epantofi", id: "5900000000202", title: "Cizme de cauciuc impermeabile", price: 399.9, category: "Încălțăminte", color: "negru", variants: SHOES },
  { store: "aboutyou", id: "31000202", title: "Geacă de iarnă matlasată", price: 389.9, category: "Geci", color: "negru", variants: CLOTHES },
  { store: "aboutyou", id: "31000212", title: "Geacă de fâș cu glugă", price: 219.9, list: 299.9, category: "Geci", color: "verde", variants: CLOTHES },
  { store: "aboutyou", id: "31000303", title: "Blugi drepți cu talie înaltă", price: 179.9, category: "Blugi", color: "albastru", variants: JEANS },
  { store: "aboutyou", id: "31000313", title: "Blugi slim, spălătură închisă", price: 159.9, list: 229.9, category: "Blugi", color: "negru", variants: JEANS },
  // Parfumuri: variantele au prețuri diferite
  { store: "notino", id: "16000101", title: "Apă de parfum florală pentru femei", price: 455, category: "Parfumuri", variants: [["30 ml", true, 259], ["50 ml", true, 455], ["80 ml", true, 485], ["200 ml", false, 739]] },
  { store: "notino", id: "16000202", title: "Apă de toaletă lemnoasă pentru bărbați", price: 329, list: 419, category: "Parfumuri", variants: [["50 ml", true, 329], ["100 ml", true, 449]] },
  // Casă: JYSK nu spune stocul
  { store: "jysk", id: "prosop-baie-bumbac-demo-50x100", title: "Prosop de baie din bumbac 50x100", price: 18.5, category: "Casă", color: "bej" },
  { store: "jysk", id: "perna-puf-sintetic-demo-50x70", title: "Pernă din puf sintetic 50x70, fermitate medie", price: 49.99, list: 69.99, category: "Casă", color: "alb" },
];

const slug = (s: string) =>
  fold(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

/** Linkuri cu „demo” în ele: un cod inventat nu trebuie să ducă la un produs real din magazin. */
function urlFor(i: Item): string {
  const name = `${slug(i.title)}-demo`;
  switch (i.store) {
    case "amazon":
      return `https://www.amazon.de/dp/${i.id}`;
    case "altex":
      return `https://altex.ro/${name}/cpd/${i.id}/`;
    case "forit":
      return `https://www.forit.ro/${name}-bp${i.id}`;
    case "carrefour":
      return `https://carrefour.ro/produse/${name}-${i.id}`;
    case "elefant":
      return `https://www.elefant.ro/${name}_${i.id}`;
    case "notino":
      return `https://www.notino.ro/demo/${name}/p-${i.id}/`;
    case "aboutyou":
      return `https://www.aboutyou.ro/p/demo/${name}-${i.id}`;
    case "epantofi":
      return `https://epantofi.ro/p/${name}-${i.id}`;
    case "jysk":
      return `https://jysk.ro/casa/demo/${i.id}`;
    case "ozone":
      return `https://www.ozone.ro/product/${name}/`;
    case "f64":
      return `https://www.f64.ro/${name}/p`;
    case "mobexpert":
      return `https://mobexpert.ro/products/${name}`;
    default:
      // Magazinele simple n-au produse în catalogul demo; un link generic, tot cu „demo”.
      return `${SIMPLE_STORES.find((s) => s.code === i.store)!.origin}/${name}`;
  }
}

/** Fără diacritice și litere mari, ca „casti” să găsească „Căști”. */
function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Linkul unei variante. About You alege mărimea cu `?vid=`; la Notino fiecare variantă e o pagină
 * (`/p-<cod>/`). La epantofi linkul nu alege mărimea, așa că toate mărimile au același link.
 */
function variantUrl(i: Item, base: string, index: number): string {
  if (i.store === "aboutyou") return `${base}?vid=${i.id.slice(-3)}${String(index + 1).padStart(3, "0")}`;
  if (i.store === "notino") return base.replace(/p-\d+\/$/, `p-${Number(i.id) + 1 + index}/`);
  return base;
}

export const CATALOG: SearchResult[] = ITEMS.map((i) => {
  const url = urlFor(i);
  const priceBani = Math.round(i.price * 100);
  const variants: ProductVariant[] | undefined = i.variants?.map(([label, inStock, price], n) => ({
    label,
    url: variantUrl(i, url, n),
    priceBani: price != null ? Math.round(price * 100) : priceBani,
    inStock,
  }));
  return {
    store: i.store,
    externalId: i.id,
    url,
    title: i.title,
    priceBani,
    currency: i.store === "amazon" ? "EUR" : "RON",
    imageUrl: i.photo ? `/demo/${i.photo}-640.webp` : null,
    category: i.category,
    color: i.color ?? null,
    listPriceBani: i.list != null ? Math.round(i.list * 100) : null,
    ...(variants ? { variants } : {}),
  };
});

/** Produsul din catalog după magazin și cod (al produsului sau al unei variante); pentru un link lipit. */
export function catalogByUrl(store: StoreCode, externalId: string): SearchResult | null {
  const [id] = externalId.split(":");
  return (
    CATALOG.find((c) => c.store === store && c.externalId === id) ??
    CATALOG.find((c) => c.store === store && c.variants?.some((v) => v.url.includes(`/p-${id}/`))) ??
    null
  );
}

/**
 * Prima citire simulată a unui produs adăugat: prețul din catalog, stocul și numele variantei, când e una.
 * About You: `externalId` e `<cod>:<cod mărime>`; Notino: codul variantei.
 */
export function catalogRead(
  store: StoreCode,
  externalId: string,
  /** Mărimea aleasă, când linkul n-o poate alege (epantofi). */
  label?: string,
): { priceBani: number; listPriceBani: number | null; inStock: boolean | null; variant: string | null } | null {
  const item = catalogByUrl(store, externalId);
  if (!item || item.priceBani == null) return null;
  const [, vid] = externalId.split(":");
  const v = vid
    ? item.variants?.find((x) => x.url.endsWith(`vid=${vid}`))
    : (item.variants?.find((x) => x.url.includes(`/p-${externalId}/`)) ?? item.variants?.find((x) => x.label === label));
  if (vid && !v) return null;
  const price = v?.priceBani ?? item.priceBani;
  return {
    priceBani: price,
    listPriceBani: v && v.priceBani !== item.priceBani ? null : item.listPriceBani,
    inStock: store === "jysk" ? null : (v?.inStock ?? true),
    variant: v ? variantLabel(v.label, item.category) : null,
  };
}

/** Cuvintele după care se găsește fiecare magazin în căutare. */
const STORE_WORDS: Record<StoreCode, string> = {
  altex: "altex",
  amazon: "amazon",
  forit: "forit",
  carrefour: "carrefour",
  elefant: "elefant",
  notino: "notino",
  aboutyou: "about you aboutyou",
  epantofi: "epantofi",
  jysk: "jysk",
  ozone: "ozone",
  f64: "f64",
  mobexpert: "mobexpert",
  ...(Object.fromEntries(SIMPLE_STORES.map((s) => [s.code, s.name.toLowerCase()])) as Record<SimpleStoreCode, string>),
};

/**
 * Caută în catalog și în produsele deja urmărite. Toate cuvintele trebuie să apară în titlu, categorie,
 * culoare sau numele magazinului. Fără `limit`, întoarce tot (pagina de rezultate filtrează singură).
 */
export function searchCatalog(q: string, tracked: ProductSummary[], limit: number | null = 8): SearchResult[] {
  const words = fold(q).split(/\s+/).filter((w) => w.length > 0);
  if (words.length === 0 || fold(q).trim().length < 2) return [];
  // O variantă urmărită nu apare separat: produsul ei din catalog îi arată variantele, cu cele urmărite marcate.
  const fromTracked: SearchResult[] = tracked
    .filter((p) => !p.variant)
    .map((p) => ({
      store: p.store,
      externalId: p.externalId,
      url: p.url,
      title: p.title,
      priceBani: p.priceBani,
      currency: p.currency,
      imageUrl: p.imageUrl,
      category: null,
      color: null,
      listPriceBani: p.listPriceBani,
    }));
  const seen = new Set<string>();
  const found = [...CATALOG, ...fromTracked]
    .filter((r) => {
      const key = `${r.store}:${r.externalId}`;
      if (seen.has(key)) return false;
      seen.add(key);
      const hay = `${fold(r.title)} ${fold(r.category ?? "")} ${fold(r.color ?? "")} ${STORE_WORDS[r.store]}`;
      // O mărime scrisă în căutare („sneakers 38”) se potrivește cu produsele care o au.
      return words.every((w) => hay.includes(w) || r.variants?.some((v) => fold(v.label) === w));
    })
    .sort((a, b) => Number(fold(b.title).startsWith(words[0]!)) - Number(fold(a.title).startsWith(words[0]!)));
  return limit == null ? found : found.slice(0, limit);
}
