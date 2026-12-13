/**
 * Prețul tăiat al unui produs Shopify: `compare_at_price` din datele produsului cu numele din link (`handle`), deja în
 * bani. Pagina are și datele altor produse, iar variantele pot avea alte prețuri: luăm doar obiectul al cărui `price`
 * e prețul citit. null când produsul nu e redus.
 */
export function compareAtPrice(html: string, handle: string, priceBani: number): number | null {
  const at = html.toLowerCase().indexOf(`"handle":"${handle}"`);
  if (at < 0) return null;
  const m = html.slice(at).match(/"price":(\d+),[^{}]{0,300}?"compare_at_price":(null|\d+)/);
  if (!m || Number(m[1]) !== priceBani || m[2] === "null") return null;
  return Number(m[2]);
}
