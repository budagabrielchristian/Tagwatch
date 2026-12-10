import { parseDecimalPrice } from "./money.ts";

/** Ce citim din blocul schema.org `Product` al unei pagini de produs. */
export interface JsonLdProduct {
  name: string | null;
  sku: string | null;
  priceBani: number | null;
  currency: string | null;
  /** null când pagina nu spune nimic despre stoc. */
  inStock: boolean | null;
}

type Json = Record<string, unknown>;

const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

function hasType(node: Json, type: string): boolean {
  const t = node["@type"];
  return t === type || (Array.isArray(t) && t.includes(type));
}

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

/** Primul `Product` cu ofertă din pagină. */
export function productFromJsonLd(html: string): JsonLdProduct | null {
  const products = jsonLdBlocks(html)
    .flatMap(nodes)
    .filter((n) => hasType(n, "Product"));

  for (const p of products) {
    const offers = nodes(p["offers"]).filter((o) => hasType(o, "Offer") || hasType(o, "AggregateOffer"));
    const offer = offers[0];
    if (!offer) continue;
    const price = parseDecimalPrice(offer["price"] ?? offer["lowPrice"]);
    return {
      name: typeof p["name"] === "string" ? p["name"].trim() : null,
      sku: typeof p["sku"] === "string" || typeof p["sku"] === "number" ? String(p["sku"]) : typeof offer["sku"] === "string" ? offer["sku"] : null,
      priceBani: price,
      currency: typeof offer["priceCurrency"] === "string" ? offer["priceCurrency"].toUpperCase() : null,
      inStock: stockFrom(offer["availability"]),
    };
  }
  return null;
}
