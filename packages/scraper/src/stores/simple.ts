import { matchSimpleStore, SIMPLE_STORES } from "../../../shared/src/simple-stores.ts";
import { listPriceFrom } from "../listprice.ts";
import type { StoreAdapter } from "../types.ts";
import { baseProduct, cheapestOffer, cleanTitle, finish } from "./common.ts";
import { flipProduct } from "./flip.ts";
import { jsonLdOffers } from "../jsonld.ts";
import { gymbeamSoldOut } from "./gymbeam.ts";
import { SIMPLE_EXTRAS } from "./simple-extras.ts";

/**
 * Adaptoarele magazinelor „simple” (tabelul din `packages/shared/src/simple-stores.ts`): linkul se recunoaște după
 * tipar, iar prețul, titlul și stocul vin din JSON-LD, prin `baseProduct`. Prețul tăiat și micile corecturi ale fiecărui
 * magazin sunt în `simple-extras.ts` (`own` în tabel); la ceilalți, prețul tăiat vine după platformă (`listPriceFrom`). Un magazin care are nevoie de mai mult (mărimi, alt format) primește un adaptor al
 * lui și iese din tabel. Flip rămâne în tabel pentru linkuri, dar pagina i-o citește `flipProduct`, care știe stările.
 */
export const SIMPLE_ADAPTERS: readonly StoreAdapter[] = SIMPLE_STORES.map((def) => ({
  id: def.code,
  name: def.name,
  productId(url: string) {
    const m = matchSimpleStore(url);
    return m?.store.code === def.code ? m.externalId : null;
  },
  parse(html: string, url: string) {
    if (def.code === "flip") return flipProduct(this.productId(url) ?? "", html, url);
    // GymBeam scoate oferta din JSON-LD când produsul se epuizează; prețul și stocul rămân în datele paginii.
    if (def.code === "gymbeam" && !jsonLdOffers(html).length) return gymbeamSoldOut(this.productId(url) ?? "", html, url);
    // Technomani: un produs cu variante e în stoc dacă măcar una e; prețul e al celei mai ieftine.
    const options = def.code === "technomani" ? { pick: cheapestOffer, anyVariant: true } : {};
    const base = baseProduct(def.code, this.productId(url) ?? "", html, url, options);
    const platform = def.listPrice && def.listPrice !== "own" ? { listPriceBani: listPriceFrom(def.listPrice, html, base.priceBani) } : {};
    const extra = { ...platform, ...SIMPLE_EXTRAS[def.code]?.(html, base) };
    const product = finish({ ...base, ...extra, title: cleanTitle(extra.title ?? base.title) });
    // Unde pagina nu spune stocul, nu-l ghicim din JSON-LD (unele magazine pun „InStock” la orice produs).
    return def.stock ? product : { ...product, inStock: null };
  },
}));

export const SIMPLE_ORIGINS = Object.fromEntries(SIMPLE_STORES.map((s) => [s.code, s.origin])) as Record<
  (typeof SIMPLE_STORES)[number]["code"],
  string
>;
