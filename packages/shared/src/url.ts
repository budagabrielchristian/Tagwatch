import type { StoreCode } from "./schemas";
import { matchSimpleStore, SIMPLE_STORES, type SimpleStoreCode } from "./simple-stores";

export interface ParsedProductUrl {
  store: StoreCode;
  externalId: string;
  /** URL-ul fără parametri de tracking. */
  canonicalUrl: string;
}

const AMAZON_HOST = /(^|\.)amazon\.(com|de|co\.uk|fr|it|es|nl|pl|se|com\.be)$/;

/** Domeniul fiecărui magazin, cu sau fără `www.`. Amazon are mai multe domenii, tratate separat. */
const HOSTS: Record<Exclude<StoreCode, "amazon">, string> = {
  altex: "altex.ro",
  forit: "forit.ro",
  carrefour: "carrefour.ro",
  elefant: "elefant.ro",
  notino: "notino.ro",
  aboutyou: "aboutyou.ro",
  epantofi: "epantofi.ro",
  jysk: "jysk.ro",
  ozone: "ozone.ro",
  f64: "f64.ro",
  mobexpert: "mobexpert.ro",
  ...(Object.fromEntries(SIMPLE_STORES.map((s) => [s.code, s.host])) as Record<SimpleStoreCode, string>),
};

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
  if (AMAZON_HOST.test(host)) return "amazon";
  for (const [store, domain] of Object.entries(HOSTS)) {
    if (host === domain || host === `www.${domain}`) return store as StoreCode;
  }
  return null;
}

/** Calea fără „/” final, cu litere mici. */
const clean = (path: string) => path.replace(/\/+$/, "").toLowerCase();

/**
 * Extrage magazinul și ID-ul produsului dintr-un link lipit de utilizator.
 * Aceleași reguli ca scraper-ul (packages/scraper/src/stores), ca un link acceptat aici să poată fi citit acolo.
 * Categoriile, căutarea și filtrele nu sunt produse și întorc null.
 */
export function parseProductUrl(raw: string): ParsedProductUrl | null {
  const url = parse(raw);
  const store = storeFromHost(raw);
  if (!url || !store) return null;
  const path = url.pathname;
  let m: RegExpMatchArray | null;

  const simple = matchSimpleStore(raw);
  if (simple) return { store: simple.store.code, externalId: simple.externalId, canonicalUrl: simple.canonicalUrl };

  switch (store) {
    case "altex": {
      // Doar paginile de produs (`/cpd/`). Categoriile (`/cpl/`) și căutarea (`/cauta/`) nu se urmăresc.
      m = path.match(/\/cpd\/([A-Z0-9]+)(\/|$)/i);
      if (!m) return null;
      const id = m[1]!.toUpperCase();
      return { store, externalId: id, canonicalUrl: `https://altex.ro${path.slice(0, m.index)}/cpd/${id}/` };
    }
    case "amazon": {
      m = path.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(\/|$)/i);
      if (!m) return null;
      const asin = m[1]!.toUpperCase();
      return { store, externalId: asin, canonicalUrl: `https://${url.hostname}/dp/${asin}` };
    }
    case "forit":
      // `/<nume>-bp602303`
      m = clean(path).match(/^\/([a-z0-9-]+-bp(\d+))$/);
      return m ? { store, externalId: m[2]!, canonicalUrl: `https://www.forit.ro/${m[1]}` } : null;
    case "carrefour":
      // `/produse/<nume>-42509322`
      m = clean(path).match(/^\/produse\/([a-z0-9-]+-(\d{5,}))$/);
      return m ? { store, externalId: m[2]!, canonicalUrl: `https://carrefour.ro/produse/${m[1]}` } : null;
    case "elefant":
      // `/<nume>_<uuid>`
      m = clean(path).match(/^\/([a-z0-9-]+_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}))$/);
      return m ? { store, externalId: m[2]!, canonicalUrl: `https://www.elefant.ro/${m[1]}` } : null;
    case "notino": {
      // `/<marca>/<nume>/p-16314471/` alege varianta (ml, nuanța); altfel codul e la finalul numelui.
      const p = clean(path);
      m = p.match(/^(\/[a-z0-9-]+\/[a-z0-9-]+)\/p-(\d+)$/);
      if (m) return { store, externalId: m[2]!, canonicalUrl: `https://www.notino.ro${m[1]}/p-${m[2]}/` };
      m = p.match(/^\/[a-z0-9-]+\/[a-z0-9-]+-(\d{5,})$/);
      return m ? { store, externalId: m[1]!, canonicalUrl: `https://www.notino.ro${p}/` } : null;
    }
    case "aboutyou": {
      // `/p/<marca>/<nume>-<cod>`; `?vid=<cod>` alege mărimea, iar fiecare mărime se urmărește separat.
      m = clean(path).match(/^\/p\/([a-z0-9-]+)\/([a-z0-9-]+-(\d{5,}))$/);
      if (!m) return null;
      const vid = url.searchParams.get("vid");
      const base = `https://www.aboutyou.ro/p/${m[1]}/${m[2]}`;
      return /^\d+$/.test(vid ?? "")
        ? { store, externalId: `${m[3]}:${vid}`, canonicalUrl: `${base}?vid=${vid}` }
        : { store, externalId: m[3]!, canonicalUrl: base };
    }
    case "epantofi":
      // `/p/<nume>-<cod de bare>`
      m = clean(path).match(/^\/p\/([a-z0-9-]+-(\d{8,14}))$/);
      return m ? { store, externalId: m[2]!, canonicalUrl: `https://epantofi.ro/p/${m[1]}` } : null;
    case "jysk": {
      // `/<cameră>/<categorie>/<nume-produs>`, fără cod; produsul e ultima parte, cu cel puțin trei cuvinte.
      const parts = clean(path).split("/").filter(Boolean);
      const last = parts.at(-1) ?? "";
      if (parts.length < 3 || !/^[a-z0-9]+(-[a-z0-9]+){2,}$/.test(last)) return null;
      return { store, externalId: last, canonicalUrl: `https://jysk.ro/${parts.join("/")}` };
    }
    case "ozone":
      // `/product/<nume>/`, fără cod; ID-ul e numele.
      m = clean(path).match(/^\/product\/([a-z0-9-]+)$/);
      return m ? { store, externalId: m[1]!, canonicalUrl: `https://www.ozone.ro/product/${m[1]}/` } : null;
    case "f64":
      // `/<nume>/p` (VTEX)
      m = clean(path).match(/^\/([a-z0-9-]+)\/p$/);
      return m ? { store, externalId: m[1]!, canonicalUrl: `https://www.f64.ro/${m[1]}/p` } : null;
    case "mobexpert":
      // `/products/<cod>` (Shopify)
      m = clean(path).match(/^\/products\/([a-z0-9-]+)$/);
      return m ? { store, externalId: m[1]!, canonicalUrl: `https://mobexpert.ro/products/${m[1]}` } : null;
    default:
      // Un magazin simplu cu un link care nu e de produs (categorie, căutare).
      return null;
  }
}

/** Un titlu provizoriu din slug-ul URL-ului, afișat până vine titlul real. Scurtat la `max` caractere. */
export function titleFromUrl(raw: string, max = 70): string | null {
  const url = parse(raw);
  if (!url) return null;
  const slug = url.pathname
    .split("/")
    .filter(Boolean)
    .find((s) => s.includes("-") && s.length > 12);
  if (!slug) return null;
  const words = decodeURIComponent(slug)
    // `.html` (GymBeam, Okian, Springfarma) nu face parte din nume.
    .replace(/\.html?$/i, "")
    .replace(/_[0-9a-f-]{36}$/i, "")
    .replace(/-(bp\d+|\d{5,})$/i, "")
    .replace(/-+/g, " ")
    .trim();
  const short = words.length > max ? `${words.slice(0, max).trimEnd()}…` : words;
  return short.charAt(0).toUpperCase() + short.slice(1);
}
