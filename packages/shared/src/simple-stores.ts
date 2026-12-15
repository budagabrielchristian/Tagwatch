/**
 * Magazinele „simple”: prețul, titlul și stocul vin din JSON-LD-ul paginii (`baseProduct` din scraper), fără cod
 * special. Un magazin de aici are nevoie doar de host, de tiparul linkului de produs și de linkul curat.
 * Verificate pe 11 decembrie 2026 (Lidl și Motivi pe 13 decembrie, Beautymania și GymBeam pe 15): robots.txt permite paginile de produs, robotul nostru primește prețul în pagină,
 * iar termenii nu interzic roboții (detalii în docs/surse-scraping.md, „Verificare extinsă”).
 *
 * Importă doar `condition.ts` (cu extensie), ca să-l poată folosi și scraper-ul rulat direct cu `node`.
 * Prețul tăiat (`listPrice`): `own` = regula magazinului din `packages/scraper/src/stores/simple-extras.ts`, altfel
 * platforma din `packages/scraper/src/listprice.ts`; null unde nu apare în pagină (Tefal afișează doar „PRP”, prețul
 * recomandat) sau n-am găsit încă un produs redus pe care să-l verificăm.
 */

import { gradeFromParam, hasGrades } from "./condition.ts";

export interface SimpleStore {
  code: string;
  name: string;
  /** Domeniul, fără `www.`; linkurile cu și fără `www.` sunt recunoscute la fel. */
  host: string;
  /** Adresa de unde pornește scraper-ul (robots.txt, sitemap-uri). */
  origin: string;
  /** Tiparul căii unui produs, fără „/” final. Categoriile, căutarea și filtrele nu trebuie să se potrivească. */
  path: RegExp;
  /** Indexul grupului din `path` care e ID-ul produsului. */
  idGroup: number;
  /** Linkul curat (fără parametri), din grupurile lui `path`. */
  canonical: (m: RegExpMatchArray) => string;
  /** Pagina spune dacă produsul e în stoc. */
  stock: boolean;
  /** De unde citim prețul tăiat; null dacă nu apare în pagină sau nu l-am găsit încă. */
  listPrice: ListPriceSource | "own" | null;
}

/** Platforma paginii, pentru prețul tăiat: fiecare își arată perechea „preț vechi / preț nou” altfel. */
export type ListPriceSource = "shopify" | "magento" | "woocommerce" | "lidl" | "lensa" | "sylius";

export const SIMPLE_STORES = [
  {
    code: "hornbach",
    name: "Hornbach",
    host: "hornbach.ro",
    origin: "https://www.hornbach.ro",
    // `/p/<nume>/<cod>/`; categoriile sunt `/c/…`.
    path: /^\/p\/([a-z0-9-]+)\/(\d+)$/i,
    idGroup: 2,
    canonical: (m) => `https://www.hornbach.ro/p/${m[1]}/${m[2]}/`,
    stock: false,
    listPrice: null,
  },
  {
    code: "bonami",
    name: "Bonami",
    host: "bonami.ro",
    origin: "https://www.bonami.ro",
    // `/p/<nume>`; categoriile sunt `/c/…`.
    path: /^\/p\/([a-z0-9-]+)$/i,
    idGroup: 1,
    canonical: (m) => `https://www.bonami.ro/p/${m[1]}`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "okian",
    name: "Okian",
    host: "okian.ro",
    origin: "https://okian.ro",
    // `/<nume>-<ISBN>.html`; categoriile (`/books.html`, `/books/….html`) n-au ISBN la final.
    path: /^\/([a-z0-9-]+-(\d{9}[\dx]|\d{13}))\.html$/i,
    idGroup: 2,
    canonical: (m) => `https://okian.ro/${m[1]}.html`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "flip",
    name: "Flip",
    host: "flip.ro",
    origin: "https://flip.ro",
    // `/magazin/<marcă>/<nume>/<cod>/`; categoriile sunt `/telefoane/…`.
    path: /^\/magazin\/([a-z0-9-]+)\/([a-z0-9-]+)\/(\d+)$/i,
    idGroup: 3,
    canonical: (m) => `https://flip.ro/magazin/${m[1]}/${m[2]}/${m[3]}/`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "technomani",
    name: "Technomani",
    host: "technomani.ro",
    origin: "https://technomani.ro",
    // `/product/<nume>/`.
    path: /^\/product\/([a-z0-9-]+)$/i,
    idGroup: 1,
    canonical: (m) => `https://technomani.ro/product/${m[1]}/`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "tefal",
    name: "Tefal",
    host: "tefal.ro",
    origin: "https://www.tefal.ro",
    // `/<nume>-<model>…` (ex. `mixer-de-mana-prep-mix-ht462138-alb-500-w`); categoriile n-au cod de model.
    path: /^\/((?:[a-z0-9]+-)*[a-z]{1,3}\d{5,}[a-z0-9]*(?:-[a-z0-9]+)*)$/i,
    idGroup: 1,
    canonical: (m) => `https://www.tefal.ro/${m[1]}`,
    stock: true,
    listPrice: null,
  },
  {
    code: "springfarma",
    name: "Springfarma",
    host: "springfarma.com",
    origin: "https://www.springfarma.com",
    // `/<nume>.html`, un singur segment; categoriile au mai multe (`/vitamine-si-suplimente/….html`).
    path: /^\/([a-z0-9]+(?:-[a-z0-9]+){2,})\.html$/i,
    idGroup: 1,
    canonical: (m) => `https://www.springfarma.com/${m[1]}.html`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "animax",
    name: "Animax",
    host: "animax.ro",
    origin: "https://animax.ro",
    // Shopify: `/products/<nume>`.
    path: /^\/products\/([a-z0-9-]+)$/i,
    idGroup: 1,
    canonical: (m) => `https://animax.ro/products/${m[1]}`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "autobon",
    name: "Anvelope Autobon",
    host: "anvelope-autobon.ro",
    origin: "https://www.anvelope-autobon.ro",
    // `/anvelope-<marcă>/<model>/<dimensiune>-<cod>/` (ex. `/anvelope-cooper/cooper-cobra-g-t/235-60-r15-5767/`).
    // Dimensiunea începe cu o cifră; `/anvelope-auto/<marcă>/<model>/` sunt pagini de modele de mașini, nu produse.
    path: /^\/(anvelope-(?!auto\/)[a-z0-9-]+)\/([a-z0-9-]+)\/(\d[a-z0-9-]*-\d+(?:-[a-z]+)?)$/i,
    idGroup: 3,
    canonical: (m) => `https://www.anvelope-autobon.ro/${m[1]}/${m[2]}/${m[3]}/`,
    stock: true,
    listPrice: null,
  },
  {
    code: "hamza",
    name: "Hamza",
    host: "hamza.ro",
    origin: "https://hamza.ro",
    // Shopify: `/products/<nume>`, și în engleză (`/en/products/…`), care e același produs.
    path: /^\/(?:[a-z]{2}\/)?products\/([a-z0-9-]+)$/i,
    idGroup: 1,
    canonical: (m) => `https://hamza.ro/products/${m[1]}`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "teilor",
    name: "Teilor",
    host: "teilor.ro",
    origin: "https://www.teilor.ro",
    // `/product/<nume>-<cod>-<culoare>`.
    path: /^\/product\/([a-z0-9-]+)$/i,
    idGroup: 1,
    canonical: (m) => `https://www.teilor.ro/product/${m[1]}`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "daar",
    name: "DAAR",
    host: "daar.ro",
    origin: "https://daar.ro",
    // `/product/<nume>-<cod>-<culoare>` (aceeași platformă ca Teilor).
    path: /^\/product\/([a-z0-9-]+)$/i,
    idGroup: 1,
    canonical: (m) => `https://daar.ro/product/${m[1]}`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "lensa",
    name: "Lensa",
    host: "lensa.ro",
    origin: "https://lensa.ro",
    // `/<tip>-<marcă>-<model>/`, un singur segment cu cel puțin cinci cuvinte și o cifră;
    // categoriile (`/ochelari-soare/`) sunt scurte și fără cifre.
    path: /^\/(?=[a-z0-9-]*\d)([a-z0-9]+(?:-[a-z0-9]+){4,})$/i,
    idGroup: 1,
    canonical: (m) => `https://lensa.ro/${m[1]}/`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "mac",
    name: "MAC",
    host: "maccosmetics.ro",
    origin: "https://www.maccosmetics.ro",
    // `/product/<nume>`; `/products/<nume>` (cu „s”) e o colecție.
    path: /^\/product\/([a-z0-9-]+)$/i,
    idGroup: 1,
    canonical: (m) => `https://www.maccosmetics.ro/product/${m[1]}`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "obsentum",
    name: "Obsentum",
    host: "obsentum.com",
    origin: "https://obsentum.com",
    // `/ro/product/<COD>/<nume>/`; doar varianta în română.
    path: /^\/ro\/product\/([a-z0-9_]+)\/([^/]+)$/i,
    idGroup: 1,
    canonical: (m) => `https://obsentum.com/ro/product/${m[1]}/${m[2]}/`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "lidl",
    name: "Lidl",
    host: "lidl.ro",
    origin: "https://www.lidl.ro",
    // `/p/<nume>/p<cod>`; categoriile sunt `/c/…`. Sitemap-ul de produse e o arhivă .gz.
    path: /^\/p\/([a-z0-9-]+)\/p(\d+)$/i,
    idGroup: 2,
    canonical: (m) => `https://www.lidl.ro/p/${m[1]}/p${m[2]}`,
    // Lidl nu vinde online: pagina spune mereu „fără stoc”, deși produsul e în magazine.
    stock: false,
    listPrice: "lidl",
  },
  {
    code: "motivi",
    name: "Motivi",
    host: "motivi.com",
    origin: "https://www.motivi.com",
    // `/ro_RO/<nume>-<COD>.html`; doar varianta în română. Sitemap-urile n-au paginile `ro_RO`: produsele intră
    // doar din linkurile urmărite, nu și din catalog.
    path: /^\/ro_RO\/([^/]+)-([a-z0-9]{12,16})\.html$/i,
    idGroup: 2,
    canonical: (m) => `https://www.motivi.com/ro_RO/${m[1]}-${m[2]}.html`,
    stock: true,
    listPrice: null,
  },
  {
    code: "beautymania",
    name: "Beautymania",
    host: "beautymania.ro",
    origin: "https://beautymania.ro",
    // `/<nume>.html`, un singur segment. Categoriile mari stau tot la rădăcină (`/machiaj.html`, `/seturi-cadou-de-craciun.html`):
    // în sitemap sunt singurele fără poză, așa că le scoatem pe nume. Cele mai adânci au mai multe segmente.
    path: /^\/(?!(?:noutati|machiaj|ingrijire-piele|ingrijire-par|accesorii|lichidare|magazine-beauty-mania|parfumerie|kerastase-specifique|branduri|seturi-cadou-de-craciun)\.html$)([a-z0-9]+(?:-[a-z0-9]+)+)\.html$/i,
    idGroup: 1,
    canonical: (m) => `https://beautymania.ro/${m[1]}.html`,
    stock: true,
    listPrice: "own",
  },
  {
    code: "gymbeam",
    name: "GymBeam",
    host: "gymbeam.ro",
    origin: "https://gymbeam.ro",
    // `/<nume>.html`; categoriile n-au `.html` (`/proteine`, `/proteine/izolat`). Aromele și gramajele sunt oferte ale
    // aceleiași pagini (`AggregateOffer`): prețul e „de la”, cel mai mic, iar stocul e al produsului.
    path: /^\/([a-z0-9]+(?:-[a-z0-9]+)*)\.html$/i,
    idGroup: 1,
    canonical: (m) => `https://gymbeam.ro/${m[1]}.html`,
    stock: true,
    listPrice: "own",
  },
] as const satisfies readonly SimpleStore[];

/*
 * Merg tehnic cu tabelul de mai sus, dar termenii lor cer acord (docs/surse-scraping.md, „Doar cu acordul lor”).
 * Cu acordul scris, rândurile se pun înapoi în SIMPLE_STORES și codurile în StoreCode:
 *   libris:  host libris.ro, origin https://www.libris.ro, path /^\/carte\/([a-z0-9-]+)\/(\d+)$/i, idGroup 2, stoc da
 *   istyle:  host istyle.ro, origin https://istyle.ro, path /^\/products\/([a-z0-9-]+)$/i, idGroup 1, stoc nu
 */

export type SimpleStoreCode = (typeof SIMPLE_STORES)[number]["code"];

/** Magazinul simplu al unui link și ID-ul produsului; null dacă linkul nu e o pagină de produs a unuia dintre ele. */
export function matchSimpleStore(raw: string): { store: SimpleStore & { code: SimpleStoreCode }; externalId: string; canonicalUrl: string } | null {
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const store = SIMPLE_STORES.find((s) => s.host === host);
  if (!store) return null;
  const m = url.pathname.replace(/\/+$/, "").match(store.path);
  if (!m) return null;
  const externalId = m[store.idGroup]!.toLowerCase();
  const canonicalUrl = store.canonical(m);
  // Flip: `?shape=Bun` alege starea dispozitivului, iar fiecare stare se urmărește separat, ca o mărime.
  const grade = hasGrades(store.code) ? gradeFromParam(url.searchParams.get("shape")) : null;
  if (grade) return { store, externalId: `${externalId}:${grade.id}`, canonicalUrl: `${canonicalUrl}?shape=${encodeURIComponent(grade.label)}` };
  return { store, externalId, canonicalUrl };
}
