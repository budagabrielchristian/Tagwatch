import type { Condition } from "../../shared/src/condition.ts";
import type { SimpleStoreCode } from "../../shared/src/simple-stores.ts";

/** Magazinele pe care scraper-ul le știe deja. Lista e în docs/surse-scraping.md. */
export type ScraperStore =
  | "forit"
  | "itgalaxy"
  | "elefant"
  | "notino"
  | "carrefour"
  | "aboutyou"
  | "epantofi"
  | "jysk"
  | "ozone"
  | "f64"
  | "mobexpert"
  | SimpleStoreCode;

/** Ce păstrăm dintr-o pagină de produs: preț, stoc, titlu, link și adresa pozei (nu poza: o afișăm de pe serverul magazinului). Fără descrieri. */
export interface ScrapedProduct {
  store: ScraperStore;
  externalId: string;
  url: string;
  title: string;
  currency: string;
  /** Prețul de vânzare, în bani. */
  priceBani: number;
  /** Pagina a dat prețul altei variante, fiindcă a noastră nu se mai vinde: nu-l arătăm nici ca ultim preț. */
  otherVariantPrice?: boolean;
  /** Prețul tăiat afișat de magazin, în bani; null când nu e afișat unul sau nu-l putem citi. */
  listPriceBani: number | null;
  /** null când pagina nu spune (ex. JYSK încarcă stocul separat, prin JavaScript). */
  inStock: boolean | null;
  /**
   * Pagina spune disponibilitatea, dar nu ca „în stoc” sau „epuizat” (Okian: „livrare în 4–6 săptămâni”), așa că
   * `inStock` rămâne null. Doar pentru verificarea zilnică: pagina încă arată stocul.
   */
  stockStated?: boolean;
  sku: string | null;
  /** Varianta urmărită (mărimea, culoarea, cantitatea); null când pagina are una singură sau nu s-a ales una. */
  variant: string | null;
  /** Toate variantele paginii, când are mai multe, ca utilizatorul să-și aleagă mărimea. */
  variants: ScrapedVariant[];
  /** Adresa pozei principale, pe serverul magazinului; null când pagina n-o dă. */
  imageUrl?: string | null;
  /** Starea: nou, resigilat, recondiționat sau second-hand (`conditionOf`). */
  condition?: Condition;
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
