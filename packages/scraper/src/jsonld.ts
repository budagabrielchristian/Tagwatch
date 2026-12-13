import { parseDecimalPrice } from "./money.ts";

/** O ofertă găsită în datele schema.org ale paginii (un produs sau o variantă a lui). */
export interface JsonLdOffer {
  name: string | null;
  /** Numele grupului (`ProductGroup`) din care face parte varianta, dacă e cazul. */
  groupName: string | null;
  sku: string | null;
  /** Linkul ofertei, când magazinul îl dă (la variante, linkul variantei). */
  url: string | null;
  priceBani: number | null;
  currency: string | null;
  /** null când pagina nu spune nimic despre stoc. */
  inStock: boolean | null;
  /** Numele ofertei, când îl are (Notino: „La Bomba 80 ml”). */
  offerName: string | null;
  /** Mărimea și culoarea variantei, când pagina le dă (`size`, `color`). */
  size: string | null;
  color: string | null;
}

/** Ce citim din blocul schema.org `Product` al unei pagini de produs. */
export type JsonLdProduct = Pick<JsonLdOffer, "name" | "sku" | "priceBani" | "currency" | "inStock">;

type Json = Record<string, unknown>;

const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

function hasType(node: Json, type: string): boolean {
  const t = node["@type"];
  return t === type || (Array.isArray(t) && t.includes(type));
}

const str = (v: unknown): string | null =>
  typeof v === "string" ? v.trim() || null : typeof v === "number" ? String(v) : null;

/** Toate nodurile dintr-un bloc JSON-LD, inclusiv cele din `@graph` și din liste. */
function nodes(value: unknown): Json[] {
  if (Array.isArray(value)) return value.flatMap(nodes);
  if (!isObj(value)) return [];
  const graph = value["@graph"];
  return [value, ...(graph ? nodes(graph) : [])];
}

/** Blocurile `<script type="application/ld+json">`, parsate. Cele stricate se ignoră. */
export function jsonLdBlocks(html: string): unknown[] {
  const out: unknown[] = [];
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      // Unele magazine pun tab-uri și newline-uri brute în stringuri, care nu sunt JSON valid.
      out.push(JSON.parse(m[1]!.replace(/[\u0000-\u001f]+/g, " ")));
    } catch {
      // bloc invalid: îl sărim
    }
  }
  return out;
}

function stockFrom(availability: unknown): boolean | null {
  if (typeof availability !== "string") return null;
  const a = availability.toLowerCase();
  if (/instock|limitedavailability|onlineonly|presale|preorder/.test(a)) return true;
  if (/outofstock|soldout|discontinued|instoreonly/.test(a)) return false;
  return null;
}

/** Stocul unei oferte; `AggregateOffer` îl are uneori doar în ofertele dinăuntru (o ofertă pe mărime). */
function offerStock(offer: Json): boolean | null {
  const own = stockFrom(offer["availability"]);
  if (own !== null) return own;
  const inner = nodes(offer["offers"]).map((o) => stockFrom(o["availability"]));
  if (inner.includes(true)) return true;
  return inner.length && inner.every((s) => s === false) ? false : null;
}

function isOffer(o: Json): boolean {
  return hasType(o, "Offer") || hasType(o, "AggregateOffer") || (!o["@type"] && ("price" in o || "lowPrice" in o));
}

/**
 * Toate ofertele produselor din pagină, în ordinea din pagină.
 * Merge și pentru `ProductGroup` cu `hasVariant` (mărimi, culori), unde fiecare variantă are oferta ei.
 */
export function jsonLdOffers(html: string): JsonLdOffer[] {
  const out: JsonLdOffer[] = [];

  const visit = (node: Json, groupName: string | null) => {
    const name = str(node["name"]);
    const isProduct = hasType(node, "Product") || hasType(node, "ProductGroup") || ("offers" in node && !hasType(node, "Offer"));
    // Variantele se citesc și când grupul nu-și declară tipul.
    if (!isProduct) {
      if ("hasVariant" in node) for (const v of nodes(node["hasVariant"])) visit(v, name ?? groupName);
      return;
    }
    for (const offer of nodes(node["offers"]).filter(isOffer)) {
      out.push({
        name,
        groupName,
        sku: str(node["sku"]) ?? str(offer["sku"]),
        url: str(offer["url"]),
        priceBani: parseDecimalPrice(offer["price"] ?? offer["lowPrice"]),
        currency: str(offer["priceCurrency"])?.toUpperCase() ?? null,
        inStock: offerStock(offer),
        offerName: str(offer["name"]),
        size: str(node["size"]),
        color: str(node["color"]),
      });
    }
    for (const v of nodes(node["hasVariant"])) visit(v, name ?? groupName);
  };

  for (const block of jsonLdBlocks(html)) for (const n of nodes(block)) visit(n, null);
  return out;
}

/** Primul produs cu ofertă din pagină. */
export function productFromJsonLd(html: string): JsonLdProduct | null {
  const o = jsonLdOffers(html)[0];
  return o ? { name: o.name ?? o.groupName, sku: o.sku, priceBani: o.priceBani, currency: o.currency, inStock: o.inStock } : null;
}

/** Prima adresă http(s) dintr-un câmp `image` (text, listă sau `ImageObject`). */
function firstImage(v: unknown): string | null {
  if (typeof v === "string") return v.trim() || null;
  if (Array.isArray(v)) {
    for (const x of v) {
      const u = firstImage(x);
      if (u) return u;
    }
    return null;
  }
  if (isObj(v)) return firstImage(v["contentUrl"] ?? v["url"]);
  return null;
}

/** Poza produsului din JSON-LD (`Product`/`ProductGroup`), dacă o are. */
export function jsonLdImage(html: string): string | null {
  for (const block of jsonLdBlocks(html)) {
    for (const n of nodes(block)) {
      if (!(hasType(n, "Product") || hasType(n, "ProductGroup"))) continue;
      const u = firstImage(n["image"]);
      if (u) return u;
    }
  }
  return null;
}

/** `itemCondition` al primei oferte din pagină („https://schema.org/UsedCondition”), dacă îl are. */
export function jsonLdCondition(html: string): string | null {
  for (const block of jsonLdBlocks(html)) {
    for (const n of nodes(block)) {
      if (!(hasType(n, "Product") || hasType(n, "ProductGroup"))) continue;
      const own = str(n["itemCondition"]) ?? nodes(n["offers"]).map((o) => str(o["itemCondition"])).find(Boolean);
      if (own) return own;
    }
  }
  return null;
}
