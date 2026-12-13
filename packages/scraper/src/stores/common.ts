import { jsonLdOffers, type JsonLdOffer } from "../jsonld.ts";
import { ParseError, type ScrapedProduct, type ScraperStore } from "../types.ts";

const ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
  icirc: "î",
  acirc: "â",
  Icirc: "Î",
  Acirc: "Â",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code] ?? ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** Conținutul unui `<meta>`, oricare ar fi ordinea atributelor. */
export function metaContent(html: string, property: string): string | null {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const key = tag.match(/\b(?:property|name)=["']([^"']+)["']/i)?.[1];
    if (key?.toLowerCase() !== property.toLowerCase()) continue;
    const v = tag.match(/\bcontent=["']([^"']*)["']/i)?.[1];
    return v ? decodeEntities(v) : null;
  }
  return null;
}

export const cleanTitle = (t: string): string => decodeEntities(t).replace(/\s+/g, " ").trim();

/** Linkul ca host + cale, fără parametri și fără „/” final, ca să comparăm linkuri. */
export function urlKey(raw: string, base?: string): string | null {
  try {
    const u = new URL(raw, base);
    return (u.hostname.replace(/^www\./, "") + u.pathname).replace(/\/+$/, "").toLowerCase();
  } catch {
    return null;
  }
}

/** Oferta variantei din link, dacă pagina are mai multe; altfel prima. */
export function offerForUrl(offers: JsonLdOffer[], url: string): JsonLdOffer | undefined {
  const key = urlKey(url);
  return offers.find((o) => o.url && urlKey(o.url, url) === key) ?? offers[0];
}

/** Pentru o pagină cu mărimi la același preț: cea mai ieftină variantă în stoc, altfel cea mai ieftină. */
export function cheapestOffer(offers: JsonLdOffer[]): JsonLdOffer | undefined {
  // O variantă cu prețul 0 nu se vinde.
  const priced = offers.filter((o) => o.priceBani);
  const pool = priced.some((o) => o.inStock) ? priced.filter((o) => o.inStock) : priced;
  const best = [...pool].sort((a, b) => a.priceBani! - b.priceBani!)[0];
  if (!best) return offers[0];
  // Produsul e în stoc dacă măcar o mărime e în stoc.
  const anyKnown = offers.some((o) => o.inStock !== null);
  return { ...best, inStock: anyKnown ? offers.some((o) => o.inStock) : null };
}

/**
 * Numele fiecărei variante, în ordinea ofertelor: mărimea și culoarea, fără ce e la fel la toate
 * (About You: toate „roz”, deci „38”; JYSK: toate „50x100”, deci culoarea). Fără ele, ce rămâne
 * din numele ofertei după numele produsului (Notino: „80 ml”). null când nu se poate spune.
 */
export function variantLabels(offers: JsonLdOffer[]): (string | null)[] {
  const varies = (pick: (o: JsonLdOffer) => string | null) => new Set(offers.map(pick)).size > 1;
  const bySize = varies((o) => o.size);
  const byColor = varies((o) => o.color);
  return offers.map((o) => {
    const parts = [bySize ? o.size : null, byColor ? o.color : null].filter((x): x is string => Boolean(x));
    if (parts.length) return parts.join(", ");
    const base = o.name ?? o.groupName;
    if (o.offerName && base && o.offerName.startsWith(base) && o.offerName.length > base.length) {
      return o.offerName.slice(base.length).trim();
    }
    return null;
  });
}

export interface BaseOptions {
  /** Prețul tăiat afișat de magazin, în bani. */
  listPriceBani?: number | null;
  /** Cum alegem oferta când pagina are mai multe (variante). Implicit: cea din link, altfel prima. */
  pick?: (offers: JsonLdOffer[]) => JsonLdOffer | undefined;
  /** Titlul, când cel din JSON-LD nu e potrivit (ex. conține mărimea). */
  title?: string | null;
  /** Prețul afișat, când JSON-LD dă altceva (ex. prețul cu cod promoțional). */
  priceBani?: number | null;
  /** Linkul nu alege o variantă: prețul e „de la”, nu al unei mărimi anume. */
  anyVariant?: boolean;
}

/** Partea comună: titlul, prețul, moneda și stocul din JSON-LD; fiecare magazin adaugă ce lipsește. */
export function baseProduct(
  store: ScraperStore,
  externalId: string,
  html: string,
  url: string,
  options: BaseOptions = {},
): ScrapedProduct {
  const offers = jsonLdOffers(html);
  const offer = options.pick ? options.pick(offers) : offerForUrl(offers, url);
  const priceBani = options.priceBani ?? offer?.priceBani ?? null;
  if (!offer || priceBani === null) throw new ParseError(store, url, "pagina nu are preț în datele structurate");
  // Unele magazine pun 0 la produsele fără preț afișat (de obicei epuizate): nu e un preț real.
  if (priceBani <= 0) throw new ParseError(store, url, "produsul nu are preț afișat (0)");

  const title = cleanTitle(options.title ?? offer.name ?? offer.groupName ?? metaContent(html, "og:title") ?? "");
  if (!title) throw new ParseError(store, url, "pagina nu are titlu");

  const labels = variantLabels(offers);
  const variants =
    offers.length > 1 && labels.every((l) => l !== null)
      ? offers.map((o, i) => ({
          label: labels[i]!,
          url: o.url ? absoluteUrl(o.url, url) : null,
          priceBani: o.priceBani,
          inStock: o.inStock,
        }))
      : [];
  const index = offers.indexOf(offer);
  const variant = variants.length && !options.anyVariant && index >= 0 ? labels[index]! : null;

  return finish({
    store,
    externalId,
    url,
    title,
    currency: offer.currency ?? "RON",
    priceBani,
    listPriceBani: options.listPriceBani ?? null,
    inStock: offer.inStock,
    sku: offer.sku,
    variant,
    variants,
  });
}

/** Un preț „tăiat” mai mic sau egal cu prețul de acum nu e o reducere. */
export function finish(p: ScrapedProduct): ScrapedProduct {
  return { ...p, listPriceBani: p.listPriceBani !== null && p.listPriceBani > p.priceBani ? p.listPriceBani : null };
}

/** Un link relativ din pagină, făcut absolut; null dacă nu e link. */
export function absoluteUrl(raw: string, base: string): string | null {
  try {
    return new URL(raw, base).href;
  } catch {
    return null;
  }
}

/** `new URL()` care nu aruncă. */
export function tryUrl(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

export const onHost = (u: URL, host: string): boolean => u.hostname === host || u.hostname === `www.${host}`;
