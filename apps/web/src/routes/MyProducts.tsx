import { CONDITION_LABEL, CONDITIONS, type Condition, type ProductSummary } from "@tagwatch/shared";
import { SlidersHorizontal } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { productKey, useProducts } from "@/api/queries";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { CheckRow, Group, Toggle } from "@/components/Filters";
import { ProductCard } from "@/components/ProductCard";
import { STORE_NAME } from "@/components/StoreChip";
import { SortMenu } from "@/components/SortMenu";
import { useFirstTime } from "@/lib/seen";
import { dur, ease } from "@/motion/tokens";

const GRID = "grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 xl:grid-cols-3";
/** Produsele al căror tip nu-l recunoaștem după nume. */
const OTHER = "Altele";

const SORTS = [
  { value: "recente", label: "Adăugate recent" },
  { value: "pret-crescator", label: "Preț crescător" },
  { value: "pret-descrescator", label: "Preț descrescător" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

const categoryOf = (p: ProductSummary) => p.category ?? OTHER;
/** Prețul de comparat: cel de acum, altfel ultimul cunoscut (fără stoc). Fără niciunul, la coadă. */
const priceOf = (p: ProductSummary) => p.priceBani ?? p.lastPriceBani ?? null;
const discounted = (p: ProductSummary) => p.priceBani != null && p.listPriceBani != null && p.listPriceBani > p.priceBani;
const dropped = (p: ProductSummary) => p.priceBani != null && p.previousPriceBani != null && p.priceBani < p.previousPriceBani;

function sorted(list: ProductSummary[], sort: Sort): ProductSummary[] {
  if (sort === "recente") return list;
  const dir = sort === "pret-crescator" ? 1 : -1;
  return [...list].sort((a, b) => {
    const pa = priceOf(a);
    const pb = priceOf(b);
    if (pa == null || pb == null) return pa == null ? (pb == null ? 0 : 1) : -1;
    return (pa - pb) * dir;
  });
}

/** Câte produse are fiecare valoare, de la cea mai des întâlnită. */
function facet<T extends string>(list: ProductSummary[], key: (p: ProductSummary) => T): [T, number][] {
  const counts = new Map<T, number>();
  for (const p of list) counts.set(key(p), (counts.get(key(p)) ?? 0) + 1);
  return [...counts].sort(([a, n], [b, m]) => m - n || a.localeCompare(b, "ro"));
}

/** Filtrele stau în adresă (`?categorie=Telefoane&magazin=forit`), ca să rămână la întoarcere. */
function useFilters() {
  const [params, setParams] = useSearchParams();
  const filters = {
    categories: params.getAll("categorie"),
    stores: params.getAll("magazin"),
    conditions: params.getAll("stare"),
    discounted: params.get("reduse") === "1",
    dropped: params.get("scazute") === "1",
    inStock: params.get("in-stoc") === "1",
    withAlert: params.get("cu-alerta") === "1",
    sort: (SORTS.find((s) => s.value === params.get("ordine"))?.value ?? "recente") as Sort,
  };
  const update = (patch: Record<string, string | string[] | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      next.delete(key);
      for (const v of value == null ? [] : Array.isArray(value) ? value : [value]) next.append(key, v);
    }
    setParams(next, { replace: true });
  };
  const toggle = (key: string, value: string) => {
    const current = params.getAll(key);
    update({ [key]: current.includes(value) ? current.filter((v) => v !== value) : [...current, value] });
  };
  const clear = () =>
    update({ categorie: null, magazin: null, stare: null, reduse: null, scazute: null, "in-stoc": null, "cu-alerta": null });
  const active =
    filters.categories.length +
    filters.stores.length +
    filters.conditions.length +
    [filters.discounted, filters.dropped, filters.inStock, filters.withAlert].filter(Boolean).length;
  return { filters, update, toggle, clear, active };
}

/** Toate produsele urmărite, cu filtrele în stânga (sub un buton, pe telefon). */
export function MyProducts() {
  const { data: products, isLoading, isError, refetch } = useProducts();
  const { filters: f, update, toggle, clear, active } = useFilters();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const animateIn = useFirstTime("my-products", { persist: false });

  const all = useMemo(() => products ?? [], [products]);
  const key = [f.categories, f.stores, f.conditions].map((l) => l.join(",")).join("|");
  const shown = useMemo(
    () =>
      sorted(
        all.filter(
          (p) =>
            (!f.categories.length || f.categories.includes(categoryOf(p))) &&
            (!f.stores.length || f.stores.includes(p.store)) &&
            (!f.conditions.length || f.conditions.includes(p.condition ?? "new")) &&
            (!f.discounted || discounted(p)) &&
            (!f.dropped || dropped(p)) &&
            (!f.inStock || p.inStock !== false) &&
            (!f.withAlert || p.watching),
        ),
        f.sort,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, key, f.discounted, f.dropped, f.inStock, f.withAlert, f.sort],
  );

  // „Altele” la final: nu e o categorie, ci ce n-am recunoscut.
  const categories = facet(all, categoryOf).sort(([a], [b]) => (a === OTHER ? 1 : b === OTHER ? -1 : 0));
  const stores = facet(all, (p) => p.store);
  const conditions = facet(all, (p) => p.condition ?? "new").sort(
    ([a], [b]) => CONDITIONS.indexOf(a as Condition) - CONDITIONS.indexOf(b as Condition),
  );

  const panel = (
    <div className="flex flex-col gap-7">
      <Toggle
        label="Doar cu alertă"
        hint="Produsele pentru care ai pornit o alertă."
        checked={f.withAlert}
        onChange={(v) => update({ "cu-alerta": v ? "1" : null })}
      />
      <Toggle
        label="Doar reduse acum"
        hint="Magazinul afișează un preț tăiat. Verdictul spune dacă reducerea e reală."
        checked={f.discounted}
        onChange={(v) => update({ reduse: v ? "1" : null })}
      />
      <Toggle
        label="Doar ieftinite"
        hint="Prețul a scăzut de la verificarea dinainte."
        checked={f.dropped}
        onChange={(v) => update({ scazute: v ? "1" : null })}
      />
      <Toggle
        label="Doar în stoc"
        hint="Fără produsele epuizate."
        checked={f.inStock}
        onChange={(v) => update({ "in-stoc": v ? "1" : null })}
      />

      {categories.length > 1 && (
        <Group title="Categorie">
          {categories.map(([c, n]) => (
            <CheckRow key={c} label={c} count={n} checked={f.categories.includes(c)} onChange={() => toggle("categorie", c)} />
          ))}
        </Group>
      )}

      {stores.length > 1 && (
        <Group title="Magazin">
          {stores.map(([s, n]) => (
            <CheckRow key={s} label={STORE_NAME[s]} count={n} checked={f.stores.includes(s)} onChange={() => toggle("magazin", s)} />
          ))}
        </Group>
      )}

      {conditions.some(([c]) => c !== "new") && (
        <Group title="Stare">
          {conditions.map(([c, n]) => (
            <CheckRow
              key={c}
              label={CONDITION_LABEL[c as Condition]}
              count={n}
              checked={f.conditions.includes(c)}
              onChange={() => toggle("stare", c)}
            />
          ))}
        </Group>
      )}

      {active > 0 && (
        <button type="button" onClick={clear} className="h-11 w-fit text-body text-link underline-offset-4 hover:underline">
          Șterge filtrele
        </button>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[clamp(1.5rem,2.6vw,2rem)] font-normal leading-tight tracking-[-0.03em] text-ink">Produsele mele</h1>
          {products && (
            <p className="mt-1 text-body text-ink-2" aria-live="polite">
              {active ? `${shown.length} din ${all.length} produse` : `${all.length} ${all.length === 1 ? "produs" : "produse"}`}
            </p>
          )}
        </div>
        {all.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-expanded={filtersOpen}
              aria-controls="filtre-mobil"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong px-4 text-body text-ink transition-colors duration-150 hover:bg-surface-2 lg:hidden"
            >
              <SlidersHorizontal size={16} aria-hidden="true" />
              Filtre{active ? ` (${active})` : ""}
            </button>
            <SortMenu value={f.sort} options={SORTS} onChange={(v) => update({ ordine: v === "recente" ? null : v })} />
          </div>
        )}
      </header>

      {isError && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-line bg-surface p-5">
          <p className="text-base text-ink">Nu am putut încărca produsele.</p>
          <Button variant="secondary" onClick={() => void refetch()}>
            Încearcă din nou
          </Button>
        </div>
      )}

      {products && products.length === 0 && <EmptyState />}

      {(isLoading || all.length > 0) && (
        <>
          <AnimatePresence initial={false}>
            {filtersOpen && (
              <motion.div
                id="filtre-mobil"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1, transition: { duration: dur.base, ease: ease.out } }}
                exit={{ height: 0, opacity: 0, transition: { duration: dur.fast } }}
                className="overflow-hidden lg:hidden"
              >
                <div className="rounded-lg border border-line bg-surface p-5">{panel}</div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="grid items-start gap-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
            <aside aria-label="Filtre" className="sticky top-24 hidden max-h-[calc(100vh-7rem)] overflow-y-auto overflow-x-hidden pr-1 pl-1 -ml-1 lg:block">
              {isLoading ? <div className="h-72 animate-pulse rounded-lg bg-surface-2" /> : panel}
            </aside>

            <section aria-label="Produse" className="min-w-0">
              {isLoading ? (
                <ul className={GRID} aria-label="Se încarcă">
                  {[0, 1, 2].map((i) => (
                    <li key={i} className="h-[400px] animate-pulse rounded-lg bg-surface-2" />
                  ))}
                </ul>
              ) : shown.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-lg bg-surface-2 px-6 py-14 text-center">
                  <p className="text-base text-ink">Niciun produs nu se potrivește cu filtrele.</p>
                  <Button variant="secondary" onClick={clear}>
                    Șterge filtrele
                  </Button>
                </div>
              ) : (
                <ul className={GRID}>
                  <AnimatePresence initial={false}>
                    {shown.map((p, i) => (
                      <ProductCard key={productKey(p)} product={p} index={i} animateIn={animateIn} />
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
