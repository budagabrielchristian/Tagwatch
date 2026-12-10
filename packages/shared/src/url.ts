import type { StoreCode } from "./schemas";

export interface ParsedProductUrl {
  store: StoreCode;
  externalId: string;
  /** URL-ul fără parametri de tracking. */
  canonicalUrl: string;
}

const AMAZON_HOST = /(^|\.)amazon\.(com|de|co\.uk|fr|it|es|nl|pl|se|com\.be)$/;

function parse(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
}

/** Recunoaște magazinul (doar din host) imediat ce utilizatorul a lipit un link, înainte de ID. */
export function storeFromHost(raw: string): StoreCode | null {
  const url = parse(raw);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  if (host === "emag.ro" || host.endsWith(".emag.ro")) return "emag";
  if (host === "altex.ro" || host.endsWith(".altex.ro")) return "altex";
  if (AMAZON_HOST.test(host)) return "amazon";
  if (host === "aboutyou.ro" || host === "www.aboutyou.ro") return "aboutyou";
  return null;
}

/**
 * Extrage magazinul și ID-ul produsului dintr-un link lipit de utilizator.
 * eMAG: `/pd/<cod>/`, Altex: `/cpd/<cod>/`, Amazon: `/dp/<ASIN>`, About You: `/p/<marca>/<nume>-<cod>?vid=<mărime>`.
 */
export function parseProductUrl(raw: string): ParsedProductUrl | null {
  const url = parse(raw);
  const store = storeFromHost(raw);
  if (!url || !store) return null;
  const path = url.pathname;

  if (store === "emag") {
    const m = path.match(/\/pd\/([A-Z0-9]+)(\/|$)/i);
    if (!m) return null;
    const slug = path.slice(0, m.index);
    return {
      store,
      externalId: m[1]!.toUpperCase(),
      canonicalUrl: `https://www.emag.ro${slug}/pd/${m[1]!.toUpperCase()}/`,
    };
  }

  if (store === "altex") {
    // Doar paginile de produs (`/cpd/`). Categoriile (`/cpl/`) și căutarea (`/cauta/`) nu se urmăresc.
    const m = path.match(/\/cpd\/([A-Z0-9]+)(\/|$)/i);
    if (!m) return null;
    const slug = path.slice(0, m.index);
    const id = m[1]!.toUpperCase();
    return { store, externalId: id, canonicalUrl: `https://altex.ro${slug}/cpd/${id}/` };
  }

  if (store === "aboutyou") {
    // `/p/<marca>/<nume>-<cod>`; `?vid=<cod>` alege mărimea, iar fiecare mărime se urmărește separat.
    const m = path.match(/^\/p\/([a-z0-9-]+)\/([a-z0-9-]+-(\d{5,}))\/?$/i);
    if (!m) return null;
    const vid = url.searchParams.get("vid");
    const base = `https://www.aboutyou.ro/p/${m[1]!.toLowerCase()}/${m[2]!.toLowerCase()}`;
    return /^\d+$/.test(vid ?? "")
      ? { store, externalId: `${m[3]}:${vid}`, canonicalUrl: `${base}?vid=${vid}` }
      : { store, externalId: m[3]!, canonicalUrl: base };
  }

  const m = path.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(\/|$)/i);
  if (!m) return null;
  const asin = m[1]!.toUpperCase();
  return { store, externalId: asin, canonicalUrl: `https://${url.hostname}/dp/${asin}` };
}

/** Un titlu provizoriu din slug-ul URL-ului, afișat până vine titlul real. */
export function titleFromUrl(raw: string): string | null {
  const url = parse(raw);
  if (!url) return null;
  const slug = url.pathname
    .split("/")
    .filter(Boolean)
    .find((s) => s.includes("-") && s.length > 12);
  if (!slug) return null;
  const words = decodeURIComponent(slug).replace(/-+/g, " ").trim();
  const short = words.length > 70 ? `${words.slice(0, 70).trimEnd()}…` : words;
  return short.charAt(0).toUpperCase() + short.slice(1);
}
