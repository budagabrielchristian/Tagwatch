import type { ListPriceSource } from "../../shared/src/simple-stores.ts";
import { parseDecimalPrice, parseRoPrice } from "./money.ts";
import { decodeEntities } from "./stores/common.ts";

/**
 * Prețul tăiat afișat de magazin, după platforma lui. Pagina are adesea și produse recomandate, cu prețurile lor:
 * de aceea fiecare extractor ia doar perechea (preț tăiat, preț de acum) al cărei preț de acum e chiar prețul citit
 * din JSON-LD. Fără o astfel de pereche, sau cu un preț tăiat mai mic sau egal, rezultatul e null.
 */
export function listPriceFrom(source: ListPriceSource, html: string, priceBani: number): number | null {
  const pairs = PAIRS[source](html);
  const match = pairs.find(([, now]) => now === priceBani);
  return match && match[0] !== null && match[0] > priceBani ? match[0] : null;
}

/** Perechi (preț tăiat, preț de acum), în bani; prețul tăiat e null când magazinul nu afișează unul. */
type Pair = [before: number | null, now: number | null];

const PAIRS: Record<ListPriceSource, (html: string) => Pair[]> = {
  // Shopify: datele produsului și ale variantelor au `price` și `compare_at_price`, deja în bani.
  shopify: (html) =>
    [...html.matchAll(/"price"\s*:\s*(\d+)\s*,[^{}]{0,400}?"compare_at_price"\s*:\s*(\d+|null)/g)].map((m) => [
      m[2] === "null" ? null : Number(m[2]),
      Number(m[1]),
    ]),

  // Magento: în cutia de preț a fiecărui produs, `product-price-<id>` (prețul final) și `old-price-<id>`.
  magento: (html) => {
    const byId = new Map<string, { now?: number | null; before?: number | null }>();
    for (const m of html.matchAll(/<span\b[^>]*\bdata-price-amount="[^"]*"[^>]*>/gi)) {
      const tag = m[0];
      const id = tag.match(/\bid="(product-price|old-price)-(\d+)"/);
      const amount = parseDecimalPrice(tag.match(/\bdata-price-amount="([^"]*)"/)?.[1]);
      if (!id) continue;
      const entry = byId.get(id[2]!) ?? {};
      if (id[1] === "product-price") entry.now ??= amount;
      else entry.before ??= amount;
      byId.set(id[2]!, entry);
    }
    return [...byId.values()].map((e): Pair => [e.before ?? null, e.now ?? null]);
  },

  // WooCommerce: variantele au `display_price` și `display_regular_price`; produsele fără variante, <del>…</del><ins>…</ins>.
  woocommerce: (html) => {
    const text = decodeEntities(html);
    const variants = [...text.matchAll(/"display_price"\s*:\s*([\d.]+)\s*,\s*"display_regular_price"\s*:\s*([\d.]+)/g)].map(
      (m): Pair => [parseDecimalPrice(m[2]), parseDecimalPrice(m[1])],
    );
    const simple = [...html.matchAll(/<del\b[^>]*>([\s\S]{0,400}?)<\/del>\s*<ins\b[^>]*>([\s\S]{0,400}?)<\/ins>/gi)].map(
      (m): Pair => [parseRoPrice(m[1]!), parseRoPrice(m[2]!)],
    );
    return [...variants, ...simple];
  },

  // Lidl: prețul tăiat e în `ods-price__stroke-price`, urmat de prețul de acum în `ods-price__value`.
  lidl: (html) =>
    [
      ...html.matchAll(
        /ods-price__stroke-price"[^>]*>\s*<s\b[^>]*>([^<]+)<\/s>[\s\S]{0,1500}?ods-price__value"[^>]*>([^<]+)</g,
      ),
    ].map((m) => [parseRoPrice(m[1]!), parseRoPrice(m[2]!)]),

  // Lensa: în cutia de preț, `old_price` cu <del>, apoi prețul de acum în `price-value`.
  lensa: (html) =>
    [
      ...html.matchAll(
        /class="old_price[^"]*"[^>]*>\s*<del>([^<]+)<\/del>\s*<\/p>\s*<h5 class="price-value[^"]*"[^>]*>\s*([^<]+)</g,
      ),
    ].map((m) => [parseRoPrice(m[1]!), parseRoPrice(m[2]!)]),

  // Sylius (Obsentum): datele butonului „Adaugă în coș” au `price` și `originalPrice`, ca text („2865 lei”).
  sylius: (html) =>
    [...decodeEntities(html).matchAll(/"price"\s*:\s*"([^"]+)"\s*,\s*"originalPrice"\s*:\s*"([^"]+)"/g)].map((m) => [
      parseRoPrice(m[2]!),
      parseRoPrice(m[1]!),
    ]),
};
