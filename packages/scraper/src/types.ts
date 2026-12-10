/** Magazinele pe care scraper-ul le știe deja. Lista e în docs/surse-scraping.md. */
export type ScraperStore = "forit" | "itgalaxy" | "elefant" | "notino" | "carrefour" | "aboutyou" | "epantofi" | "jysk";

/** Ce păstrăm dintr-o pagină de produs: doar preț, stoc, titlu și link. Fără poze sau descrieri. */
export interface ScrapedProduct {
  store: ScraperStore;
  externalId: string;
  url: string;
  title: string;
  currency: string;
  /** Prețul de vânzare, în bani. */
  priceBani: number;
  /** Prețul tăiat afișat de magazin, în bani; null când nu e afișat unul sau nu-l putem citi. */
  listPriceBani: number | null;
  /** null când pagina nu spune (ex. JYSK încarcă stocul separat, prin JavaScript). */
  inStock: boolean | null;
  sku: string | null;
  /** Varianta urmărită (mărimea, culoarea, cantitatea); null când pagina are una singură sau nu s-a ales una. */
  variant: string | null;
  /** Toate variantele paginii, când are mai multe, ca utilizatorul să-și aleagă mărimea. */
  variants: ScrapedVariant[];
}

/** O variantă a produsului: o mărime, o culoare sau o cantitate, cu linkul, prețul și stocul ei. */
export interface ScrapedVariant {
  label: string;
  url: string | null;
  priceBani: number | null;
  inStock: boolean | null;
}

export interface StoreAdapter {
  id: ScraperStore;
  name: string;
  /** Recunoaște un link de produs al magazinului și îi întoarce ID-ul. */
  productId(url: string): string | null;
  parse(html: string, url: string): ScrapedProduct;
}

export class ParseError extends Error {
  readonly store: ScraperStore;
  readonly url: string;

  constructor(store: ScraperStore, url: string, message: string) {
    super(`${store}: ${message} (${url})`);
    this.name = "ParseError";
    this.store = store;
    this.url = url;
  }
}
