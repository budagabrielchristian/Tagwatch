import { matchSimpleStore, SIMPLE_STORES } from "../../../shared/src/simple-stores.ts";
import type { StoreAdapter } from "../types.ts";
import { baseProduct } from "./common.ts";
import { flipProduct } from "./flip.ts";

/**
 * Adaptoarele magazinelor „simple” (tabelul din `packages/shared/src/simple-stores.ts`): linkul se recunoaște după
 * tipar, iar prețul, titlul și stocul vin din JSON-LD, prin `baseProduct`. Un magazin care are nevoie de mai mult
 * (preț tăiat, mărimi, alt format) primește un adaptor al lui și iese din tabel. Flip rămâne în tabel pentru linkuri,
 * dar pagina i-o citește `flipProduct`, care știe stările dispozitivelor.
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
    const product = baseProduct(def.code, this.productId(url) ?? "", html, url);
    // Unde pagina nu spune stocul, nu-l ghicim din JSON-LD (unele magazine pun „InStock” la orice produs).
    return def.stock ? product : { ...product, inStock: null };
  },
}));

export const SIMPLE_ORIGINS = Object.fromEntries(SIMPLE_STORES.map((s) => [s.code, s.origin])) as Record<
  (typeof SIMPLE_STORES)[number]["code"],
  string
>;
