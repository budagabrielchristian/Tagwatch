import { GRADES, gradeFromParam } from "../../../shared/src/condition.ts";
import { parseDecimalPrice } from "../money.ts";
import type { ScrapedProduct, ScrapedVariant } from "../types.ts";
import { baseProduct, finish, tryUrl } from "./common.ts";

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** Lista `{ name: "shape", items: […] }` din datele paginii, oriunde ar sta. */
function shapeItems(v: unknown): Json[] | null {
  if (Array.isArray(v)) {
    for (const x of v) {
      const found = shapeItems(x);
      if (found) return found;
    }
    return null;
  }
  if (!isObj(v)) return null;
  if (v["name"] === "shape" && Array.isArray(v["items"])) return v["items"].filter(isObj);
  for (const x of Object.values(v)) {
    const found = shapeItems(x);
    if (found) return found;
  }
  return null;
}

/**
 * Flip vinde același dispozitiv recondiționat în mai multe stări („Bun” … „Ca nou”), fiecare cu prețul ei. O citire a
 * paginii le dă pe toate, din `__NEXT_DATA__`. Linkul cu `?shape=` alege una; fără el, prețul e „de la”: cea mai ieftină
 * stare în stoc (JSON-LD-ul dă starea pe care o deschide pagina, care se schimbă după stoc).
 */
export function flipProduct(externalId: string, html: string, url: string): ScrapedProduct {
  const base = baseProduct("flip", externalId, html, url, { anyVariant: true });
  // Starea e la finalul numelui („…, 128 GB, Ca nou”); o ținem separat, în `variant`.
  const ending = GRADES.find((g) => base.title.endsWith(`, ${g.label}`));
  const title = ending ? base.title.slice(0, -(ending.label.length + 2)) : base.title;
  const wanted = gradeFromParam(tryUrl(url)?.searchParams.get("shape") ?? null);

  let items: Json[] = [];
  const data = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  try {
    if (data) items = shapeItems(JSON.parse(data)) ?? [];
  } catch {
    // date stricate: rămâne ce spune JSON-LD
  }
  const page = url.split("?")[0]!;
  const variants: ScrapedVariant[] = GRADES.flatMap((g) => {
    const item = items.find((i) => i["value"] === g.code);
    if (!item) return [];
    const product = isObj(item["product"]) ? item["product"] : {};
    return {
      label: g.label,
      url: `${page}?shape=${encodeURIComponent(g.label)}`,
      priceBani: parseDecimalPrice(product["price"]),
      inStock: typeof item["inStock"] === "boolean" ? item["inStock"] : null,
    };
  });
  // `previousPrice` e prețul tăiat al stării (egal cu prețul când nu e redusă). `retailPrice` e prețul mediu al unui
  // dispozitiv nou, nu un preț tăiat.
  const listPrice = (label: string) => {
    const product = items.find((i) => i["value"] === GRADES.find((g) => g.label === label)?.code)?.["product"];
    return isObj(product) ? parseDecimalPrice(product["previousPrice"]) : null;
  };

  const common = { ...base, title, variants, listPriceBani: null };
  if (wanted) {
    const v = variants.find((x) => x.label === wanted.label);
    if (v?.priceBani) return finish({ ...common, variant: wanted.label, priceBani: v.priceBani, listPriceBani: listPrice(v.label), inStock: v.inStock });
    // Pagina a deschis altă stare decât cea cerută: prețul ei nu e al nostru, deci starea asta nu se vinde acum.
    const own = ending?.label === wanted.label;
    return { ...common, variant: wanted.label, inStock: own ? base.inStock : false, otherVariantPrice: !own };
  }
  const best = variants.filter((v) => v.priceBani && v.inStock).sort((a, b) => a.priceBani! - b.priceBani!)[0];
  return finish({ ...common, variant: null, ...(best ? { priceBani: best.priceBani!, listPriceBani: listPrice(best.label), inStock: true } : {}) });
}
