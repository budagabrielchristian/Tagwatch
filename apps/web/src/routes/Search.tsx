import {
  compareSizes,
  CONDITION_LABEL,
  CONDITIONS,
  needsGrade,
  SIZE_OPTIONS,
  sizeKindFor,
  type Condition,
  type SearchResult,
  type SizeKind,
} from "@tagwatch/shared";
import { Check, SlidersHorizontal, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { useSettings } from "@/api/auth";
import { productKey, useAddProduct, useOpenProduct, useProducts, useSearchAll } from "@/api/queries";
import { inputClass } from "@/components/TextField";
import { SizePicker, sizeKey, type SearchPick } from "@/components/ProductSearch";
import { ConditionBadge } from "@/components/ConditionBadge";
import { ProductPhoto } from "@/components/ProductPhoto";
import { STORE_NAME } from "@/components/StoreChip";
import { Switch } from "@/components/Switch";
import { cn } from "@/lib/cn";
import { formatMoney, formatPct } from "@/lib/format";
import { dur, ease } from "@/motion/tokens";

type Sort = "relevanta" | "pret-crescator" | "pret-descrescator" | "reducere";

const SORTS: { value: Sort; label: string }[] = [
  { value: "relevanta", label: "Relevanță" },
  { value: "pret-crescator", label: "Preț crescător" },
  { value: "pret-descrescator", label: "Preț descrescător" },
  { value: "reducere", label: "Reducerea cea mai mare" },
];

/** Filtrele stau în link (`?q=…&cat=…&marime=shoes:38`), ca o căutare filtrată să se poată trimite cuiva. */
function useFilters() {
  const [params, setParams] = useSearchParams();
  const list = (key: string) => params.getAll(key);
  const num = (key: string) => {
    const v = Number(params.get(key));
    return params.get(key) && Number.isFinite(v) && v > 0 ? v : null;
  };
  const filters = {
    q: params.get("q") ?? "",
    categories: list("cat"),
    brands: list("marca"),
    conditions: list("stare"),
    stores: list("magazin"),
    colors: list("culoare"),
    sizes: list("marime"),
    min: num("min"),
    max: num("max"),
    discounted: params.get("reduse") === "1",
    priced: params.get("cu-pret") === "1",
    sort: (SORTS.some((s) => s.value === params.get("sort")) ? params.get("sort") : "relevanta") as Sort,
  };
  const update = (patch: Record<string, string | string[] | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      next.delete(key);
      for (const v of value == null ? [] : Array.isArray(value) ? value : [value]) if (v !== "") next.append(key, v);
    }
    setParams(next, { replace: true });
  };
  const toggle = (key: string, value: string) => {
    const current = list(key);
    update({ [key]: current.includes(value) ? current.filter((v) => v !== value) : [...current, value] });
  };
  return { filters, update, toggle };
}

export type Filters = ReturnType<typeof useFilters>["filters"];

/** Variantele care se potrivesc cu mărimile alese (în stoc sau fără date), pentru tipul de mărime al produsului. */
function matchingVariants(r: SearchResult, sizes: string[]) {
  const kind = sizeKindFor(r.category);
  if (!kind || !r.variants) return [];
  const wanted = sizes.filter((s) => s.startsWith(`${kind}:`)).map((s) => s.slice(kind.length + 1));
  return r.variants.filter((v) => wanted.includes(v.label) && v.inStock !== false);
}

/** Are una dintre mărimile alese, ca variantă sau scrisă în nume („36 41”)? */
function hasSize(r: SearchResult, sizes: string[]) {
  const kind = sizeKindFor(r.category);
  return matchingVariants(r, sizes).length > 0 || Boolean(kind && r.sizes?.some((s) => sizes.includes(`${kind}:${s}`)));
}

/** Prețul de afișat: al mărimii alese, dacă e una, altfel al produsului. */
function effectivePrice(r: SearchResult, sizes: string[]): number | null {
  const m = matchingVariants(r, sizes).map((v) => v.priceBani).filter((p): p is number => p != null);
  return m.length ? Math.min(...m) : r.priceBani;
}

const discountOf = (r: SearchResult) =>
  r.listPriceBani != null && r.priceBani != null && r.listPriceBani > r.priceBani ? 1 - r.priceBani / r.listPriceBani : null;

/** Curs aproximativ, folosit numai ca să ordonăm laolaltă prețurile în lei și în euro. */
const EUR_RON = 5;

export function applyFilters(results: SearchResult[], f: Filters): SearchResult[] {
  const out = results.filter((r) => {
    if (f.categories.length && !f.categories.includes(r.category ?? "")) return false;
    if (f.brands.length && !f.brands.includes(r.brand ?? "")) return false;
    if (f.conditions.length && !f.conditions.includes(r.condition ?? "new")) return false;
    if (f.stores.length && !f.stores.includes(r.store)) return false;
    if (f.priced && r.priceBani == null && r.lastPriceBani == null) return false;
    if (f.colors.length && !f.colors.includes(r.color ?? "")) return false;
    if (f.sizes.length && !hasSize(r, f.sizes)) return false;
    if (f.discounted && discountOf(r) == null) return false;
    const price = effectivePrice(r, f.sizes);
    // Intervalul de preț e în lei; produsele în euro (Amazon) nu se compară cu el.
    if ((f.min != null || f.max != null) && (price == null || r.currency !== "RON")) return false;
    if (f.min != null && price! < f.min * 100) return false;
    if (f.max != null && price! > f.max * 100) return false;
    return true;
  });
  // Doar pentru ordonare: euro (Amazon) aproximat în lei, ca 39,99 € să nu iasă înaintea unor căști de 60 de lei.
  const price = (r: SearchResult) => {
    const p = effectivePrice(r, f.sizes);
    return p == null ? Infinity : r.currency === "EUR" ? p * EUR_RON : p;
  };
  if (f.sort === "pret-crescator") out.sort((a, b) => price(a) - price(b));
  if (f.sort === "pret-descrescator") out.sort((a, b) => (price(b) === Infinity ? -1 : price(b)) - (price(a) === Infinity ? -1 : price(a)));
  if (f.sort === "reducere") out.sort((a, b) => (discountOf(b) ?? -1) - (discountOf(a) ?? -1));
  return out;
}

/** Valorile unui filtru, cu câte produse are fiecare, în ordinea alfabetică. */
function facet(results: SearchResult[], pick: (r: SearchResult) => string | null): [string, number][] {
  const counts = new Map<string, number>();
  for (const r of results) {
    const v = pick(r);
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => a[0].localeCompare(b[0], "ro"));
}

export function Search() {
  const { filters: f, update, toggle } = useFilters();
  const { data: results, isPending, isError } = useSearchAll(f.q);
  const { data: settings } = useSettings();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const all = results ?? [];
  const shown = useMemo(() => applyFilters(all, f), [all, f]);
  // Cardurile se desenează câte o pagină, pe măsură ce derulezi: 200 deodată întârzie pozele primelor cu o secundă.
  const [limit, setLimit] = useState(PAGE);
  // Înapoi la prima pagină doar când se schimbă căutarea, filtrele (din adresă) sau rezultatele.
  const resetKey = JSON.stringify(f);
  useEffect(() => setLimit(PAGE), [resetKey, results]);
  const more = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = more.current;
    if (!el || limit >= shown.length) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && setLimit((l) => l + PAGE), { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [limit, shown.length]);
  const kinds = useMemo(
    () => SizeKindsIn(all),
    [all],
  );
  const activeCount =
    f.categories.length + f.brands.length + f.conditions.length + f.stores.length + f.colors.length + f.sizes.length + (f.min != null || f.max != null ? 1 : 0) + (f.discounted ? 1 : 0) + (f.priced ? 1 : 0);

  const mySizes = kinds
    .map((k) => (settings?.preferences.sizes[k] ? `${k}:${settings.preferences.sizes[k]}` : null))
    .filter((x): x is string => x != null);

  if (f.q.trim().length < 2) {
    return (
      <div className="rounded-lg bg-surface-2 px-6 py-16 text-center">
        <h1 className="text-xl font-medium text-ink">Caută un produs</h1>
        <p className="mt-2 text-ink-2">Scrie cel puțin două litere în câmpul de căutare de sus.</p>
      </div>
    );
  }

  const panel = (
    <FilterPanel
      all={all}
      f={f}
      kinds={kinds}
      mySizes={mySizes}
      update={update}
      toggle={toggle}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[clamp(1.5rem,2.6vw,2rem)] font-normal leading-tight tracking-[-0.03em] text-ink">
            Rezultate pentru „{f.q.trim()}”
          </h1>
          <p className="mt-1 text-body text-ink-2" aria-live="polite">
            {isPending ? "Căutăm…" : `${shown.length} din ${all.length} produse`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            aria-expanded={filtersOpen}
            aria-controls="filtre-mobil"
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong px-4 text-body text-ink transition-colors duration-150 hover:bg-surface-2 lg:hidden"
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            Filtre{activeCount ? ` (${activeCount})` : ""}
          </button>
          <label className="flex items-center gap-2 text-body text-ink-2">
            <span className="hidden sm:inline">Ordonează</span>
            <select
              value={f.sort}
              onChange={(e) => update({ sort: e.target.value === "relevanta" ? null : e.target.value })}
              aria-label="Ordonează rezultatele"
              className={cn(inputClass, "h-11 w-auto cursor-pointer pr-8 [color-scheme:dark]")}
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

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
        <aside aria-label="Filtre" className="sticky top-24 hidden max-h-[calc(100vh-7rem)] overflow-y-auto pr-1 lg:block">
          {panel}
        </aside>

        <section aria-label="Rezultate" className="min-w-0">
          {isError ? (
            <p className="rounded-lg bg-surface-2 p-8 text-center text-up">Căutarea n-a mers. Încearcă din nou.</p>
          ) : isPending ? (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="h-80 animate-pulse rounded-lg border border-line bg-surface" />
              ))}
            </ul>
          ) : shown.length === 0 ? (
            <div className="rounded-lg bg-surface-2 px-6 py-14 text-center">
              <p className="text-lg text-ink">
                {all.length ? "Niciun produs nu trece de filtrele alese." : `Niciun produs găsit pentru „${f.q.trim()}”.`}
              </p>
              {activeCount > 0 && (
                <button
                  type="button"
                  onClick={() => update({ cat: null, marca: null, stare: null, magazin: null, culoare: null, marime: null, min: null, max: null, reduse: null, "cu-pret": null })}
                  className="mt-4 inline-flex h-11 items-center rounded-lg bg-accent px-4 text-body font-medium text-on-accent transition-[background-color,translate,scale] duration-150 hover:-translate-y-px active:scale-[0.97]"
                >
                  Șterge filtrele
                </button>
              )}
            </div>
          ) : (
            <>
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {shown.slice(0, limit).map((r, i) => (
                  <ResultCard key={productKey(r)} r={r} sizes={f.sizes} query={f.q} first={i < FIRST_ROW} />
                ))}
              </ul>
              {limit < shown.length && <div ref={more} className="h-px" aria-hidden="true" />}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function SizeKindsIn(results: SearchResult[]): SizeKind[] {
  const kinds = new Set<SizeKind>();
  for (const r of results) {
    const k = sizeKindFor(r.category);
    if (k && (r.variants?.length || r.sizes?.length)) kinds.add(k);
  }
  return (["shoes", "clothes", "jeans"] as const).filter((k) => kinds.has(k));
}

function FilterPanel({
  all,
  f,
  kinds,
  mySizes,
  update,
  toggle,
}: {
  all: SearchResult[];
  f: Filters;
  kinds: SizeKind[];
  mySizes: string[];
  update: (patch: Record<string, string | string[] | null>) => void;
  toggle: (key: string, value: string) => void;
}) {
  const categories = facet(all, (r) => r.category);
  // Mărcile, cele mai des întâlnite primele (într-o căutare de „telefon” pot fi zeci).
  const brands = facet(all, (r) => r.brand ?? null).sort((a, b) => b[1] - a[1]);
  const conditions = facet(all, (r) => r.condition ?? "new").sort(
    (a, b) => CONDITIONS.indexOf(a[0] as Condition) - CONDITIONS.indexOf(b[0] as Condition),
  );
  const stores = facet(all, (r) => r.store);
  const colors = facet(all, (r) => r.color);
  const sizesIn = (kind: SizeKind) => {
    const present = new Set(
      all.filter((r) => sizeKindFor(r.category) === kind).flatMap((r) => [...(r.variants?.map((v) => v.label) ?? []), ...(r.sizes ?? [])]),
    );
    // Întâi mărimile obișnuite; jumătățile, cele de copii și cele UK sau US, la cerere (ori când sunt deja alese).
    const usual = SIZE_OPTIONS[kind].sizes.filter((s) => present.has(s));
    const others = [...present].filter((s) => !usual.includes(s));
    const shown = showSizes || !usual.length ? [...present] : [...usual, ...others.filter((s) => f.sizes.includes(`${kind}:${s}`))];
    return { shown: shown.sort(compareSizes), hidden: usual.length ? others.length : 0 };
  };
  const [showSizes, setShowSizes] = useState(false);
  const [showBrands, setShowBrands] = useState(false);
  const usingMine = mySizes.length > 0 && mySizes.every((s) => f.sizes.includes(s)) && f.sizes.length === mySizes.length;

  return (
    <div className="flex flex-col gap-7">
      <Toggle
        label="Doar produse reduse"
        hint="Cu preț tăiat anunțat de magazin. Verdictul îl afli după ce urmărești produsul."
        checked={f.discounted}
        onChange={(v) => update({ reduse: v ? "1" : null })}
      />

      <Toggle
        label="Doar cu preț citit"
        hint="Fără produsele din catalog al căror preț nu l-am citit încă."
        checked={f.priced}
        onChange={(v) => update({ "cu-pret": v ? "1" : null })}
      />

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

      {categories.length > 1 && (
        <Group title="Tip de produs">
          {categories.map(([c, n]) => (
            <CheckRow key={c} label={c} count={n} checked={f.categories.includes(c)} onChange={() => toggle("cat", c)} />
          ))}
        </Group>
      )}

      {brands.length > 1 && (
        <Group title="Marcă">
          {(showBrands ? brands : brands.slice(0, 8)).map(([b, n]) => (
            <CheckRow key={b} label={b} count={n} checked={f.brands.includes(b)} onChange={() => toggle("marca", b)} />
          ))}
          {brands.length > 8 && (
            <button
              type="button"
              onClick={() => setShowBrands((v) => !v)}
              className="w-fit text-sm text-link underline-offset-4 hover:underline"
            >
              {showBrands ? "Mai puține" : `Toate cele ${brands.length}`}
            </button>
          )}
        </Group>
      )}

      {kinds.length > 0 && (
        <Group title="Mărime">
          {mySizes.length > 0 && (
            <button
              type="button"
              aria-pressed={usingMine}
              onClick={() => update({ marime: usingMine ? null : mySizes })}
              className={cn(
                "mb-1 inline-flex h-11 w-fit items-center gap-2 rounded-xl border px-3 text-sm transition-[background-color,border-color,translate] duration-150 pointer-fine:hover:-translate-y-px",
                usingMine ? "border-link/60 bg-accent/15 text-ink" : "border-line-strong text-ink-2 hover:text-ink",
              )}
            >
              {usingMine && <Check size={14} aria-hidden="true" />}
              Mărimile mele
            </button>
          )}
          {kinds.map((kind) => (
            <div key={kind} role="group" aria-label={`Mărime, ${SIZE_OPTIONS[kind].name.toLowerCase()}`}>
              <p className="mb-1.5 text-meta text-ink-2">{SIZE_OPTIONS[kind].name}</p>
              <div className="flex flex-wrap gap-1.5">
                {sizesIn(kind).shown.map((s) => {
                  const value = `${kind}:${s}`;
                  const on = f.sizes.includes(value);
                  return (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle("marime", value)}
                      className={cn(
                        "inline-flex h-11 min-w-11 items-center justify-center rounded-xl border px-2.5 text-sm tabular-nums transition-[background-color,border-color,color,translate] duration-150 pointer-fine:hover:-translate-y-px",
                        on ? "border-link/60 bg-accent/15 font-medium text-ink" : "border-line-strong text-ink-2 hover:text-ink",
                      )}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {kinds.some((k) => sizesIn(k).hidden > 0) && (
            <button
              type="button"
              aria-expanded={showSizes}
              onClick={() => setShowSizes((v) => !v)}
              className="w-fit text-sm text-link underline-offset-4 hover:underline"
            >
              {showSizes ? "Mai puține mărimi" : "Toate mărimile"}
            </button>
          )}
          <p className="text-meta text-ink-2">Arătăm produsele care au mărimea aleasă, fără cele epuizate.</p>
        </Group>
      )}

      <Group title="Preț (lei)">
        <PriceRange min={f.min} max={f.max} onChange={(min, max) => update({ min: min ? String(min) : null, max: max ? String(max) : null })} />
      </Group>

      {stores.length > 1 && (
        <Group title="Magazin">
          {stores.map(([s, n]) => (
            <CheckRow
              key={s}
              label={STORE_NAME[s as SearchResult["store"]]}
              count={n}
              checked={f.stores.includes(s)}
              onChange={() => toggle("magazin", s)}
            />
          ))}
        </Group>
      )}

      {colors.length > 1 && (
        <Group title="Culoare">
          <div className="flex flex-wrap gap-1.5">
            {colors.map(([c, n]) => {
              const on = f.colors.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle("culoare", c)}
                  className={cn(
                    "inline-flex h-11 items-center gap-1.5 rounded-full border px-3 text-sm transition-[background-color,border-color,color,translate] duration-150 pointer-fine:hover:-translate-y-px",
                    on ? "border-link/60 bg-accent/15 text-ink" : "border-line-strong text-ink-2 hover:text-ink",
                  )}
                >
                  {c}
                  <span className="tabular-nums text-ink-2">{n}</span>
                </button>
              );
            })}
          </div>
        </Group>
      )}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-2 text-body font-medium text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

function CheckRow({ label, count, checked, onChange }: { label: string; count: number; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-body text-ink/85 transition-colors duration-150 hover:bg-surface-2">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 accent-[var(--c-accent)]" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-meta tabular-nums text-ink-2">{count}</span>
    </label>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-body font-medium text-ink">{label}</p>
        <p className="mt-0.5 text-meta text-ink-2">{hint}</p>
      </div>
      <Switch label={label} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

/** Două câmpuri, aplicate la ieșirea din câmp sau la Enter, ca lista să nu sară la fiecare cifră. */
function PriceRange({ min, max, onChange }: { min: number | null; max: number | null; onChange: (min: number | null, max: number | null) => void }) {
  const [lo, setLo] = useState(min ? String(min) : "");
  const [hi, setHi] = useState(max ? String(max) : "");
  const commit = () => {
    const a = Number(lo.replace(/\D/g, "")) || null;
    const b = Number(hi.replace(/\D/g, "")) || null;
    if (a !== min || b !== max) onChange(a, b);
  };
  const field = (value: string, set: (v: string) => void, label: string) => (
    <label className="flex flex-1 flex-col gap-1 text-meta text-ink-2">
      {label}
      <input
        inputMode="numeric"
        value={value}
        onChange={(e) => set(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
        placeholder={label === "De la" ? "0" : "oricât"}
        className={cn(inputClass, "tabular-nums")}
      />
    </label>
  );
  return (
    <div className="flex items-end gap-2">
      {field(lo, setLo, "De la")}
      <span className="pb-3 text-ink-2" aria-hidden="true">
        –
      </span>
      {field(hi, setHi, "Până la")}
    </div>
  );
}

/** Primele rezultate (rândul de sus, pe orice ecran): pozele lor se cer imediat. */
const FIRST_ROW = 6;
/** Câte carduri se adaugă odată în pagina de căutare. */
const PAGE = 24;

function ResultCard({ r, sizes, query, first = false }: { r: SearchResult; sizes: string[]; query: string; first?: boolean }) {
  const navigate = useNavigate();
  const add = useAddProduct();
  const openProduct = useOpenProduct();
  const { data: products } = useProducts();
  const [picking, setPicking] = useState(false);
  const tracked = useMemo(() => new Map((products ?? []).map((p) => [productKey(p), p.id])), [products]);
  const kind = sizeKindFor(r.category);
  const variants = r.variants ?? [];
  const matching = matchingVariants(r, sizes);
  const price = effectivePrice(r, sizes);
  const discount = discountOf(r);
  const trackedId = tracked.get(productKey(r));
  const trackedVariants = variants.filter((v) => {
    const k = sizeKey(v.url);
    return k ? tracked.has(k) : false;
  });

  const track = (pick: SearchPick) =>
    add.mutate(pick, {
      onSuccess: (p) =>
        toast(`Urmărești acum: ${p.title}${p.variant ? `, ${p.variant}` : ""}`, {
          description: "Îi citim prețul în câteva secunde.",
          action: { label: "Deschide", onClick: () => navigate(`/p/${p.id}`) },
        }),
      onError: (e) => toast.error(e.message),
    });

  // Cu o singură mărime aleasă în filtre, butonul o urmărește direct.
  const direct = matching.length === 1 ? matching[0]! : null;
  const directKey = direct ? sizeKey(direct.url) : null;
  // Fiecare mărime e o pagină separată la magazin (Elefant, Forit): cardul e al tuturor, nu al celei din link.
  const ownPages = new Set(variants.map((v) => sizeKey(v.url)));
  const grouped = ownPages.size > 1 && ownPages.has(productKey(r));
  const openId = directKey && grouped ? tracked.get(directKey) : grouped ? undefined : (trackedId ?? (directKey ? tracked.get(directKey) : undefined));

  // Pagina produsului se poate deschide și fără să-l urmărești.
  const view = () => {
    const known = openId ?? trackedId;
    if (known) return navigate(`/p/${known}`);
    if (openProduct.isPending) return;
    openProduct.mutate(
      grouped && direct ? { ...r, url: direct.url } : r,
      { onSuccess: ({ id }) => navigate(`/p/${id}`), onError: (e) => toast.error(e.message) },
    );
  };

  return (
    <li className="flex flex-col">
      <article className="group flex flex-1 flex-col rounded-lg border border-line bg-surface p-2 transition-[translate,border-color] duration-200 pointer-fine:hover:-translate-y-0.5 pointer-fine:hover:border-line-strong">
        <div
          className={cn("aspect-[4/3] cursor-pointer overflow-hidden rounded-xl bg-surface-2", openProduct.isPending && "animate-pulse")}
          onClick={view}
          aria-hidden="true"
        >
          <ProductPhoto
            src={r.imageUrl}
            eager={first}
            className="transition-transform duration-[400ms] ease-out group-hover:scale-[1.03]"
            fallback={
              <span className="photo-empty flex h-full w-full items-center justify-center font-mono text-sm text-ink-2">
                {STORE_NAME[r.store]}
              </span>
            }
          />
        </div>
        <div className="flex flex-1 flex-col px-2 pb-2 pt-3">
          <p className="text-meta font-medium text-ink-2">
            {STORE_NAME[r.store]}
            {r.category && <> · {r.category}</>}
            {r.color && <> · {r.color}</>}
            <ConditionBadge condition={r.condition} className="ml-2 align-middle" />
          </p>
          <h2 className="mt-1 line-clamp-2 min-h-12 text-base font-medium leading-6 text-ink">
            <button
              type="button"
              onClick={view}
              disabled={openProduct.isPending}
              className="text-left decoration-line-strong underline-offset-4 hover:underline focus-visible:underline disabled:cursor-wait"
            >
              {r.title}
            </button>
          </h2>

          <div className="mt-3 flex flex-wrap items-baseline gap-x-2">
            {price != null ? (
              <span className="text-figure font-medium leading-7 tracking-[-0.02em] text-ink tabular-nums">
                {matching.length === 0 && variants.some((v) => v.priceBani !== r.priceBani) ? "de la " : ""}
                {formatMoney(price, r.currency)}
              </span>
            ) : r.lastPriceBani != null ? (
              <>
                <span className="text-figure font-medium leading-7 tracking-[-0.02em] text-ink-2 tabular-nums">
                  {formatMoney(r.lastPriceBani, r.currency)}
                </span>
                <span className="text-meta text-ink-2">fără stoc · ultimul preț</span>
              </>
            ) : (
              <span className="text-base text-ink-2">{r.source === "catalog" ? needsGrade(r) ? "Prețul depinde de stare" : "Prețul îl citim când îl urmărești" : "Nu există date"}</span>
            )}
            {discount != null && matching.length === 0 && (
              <>
                <span className="text-body text-ink-2 line-through tabular-nums">{formatMoney(r.listPriceBani!, r.currency)}</span>
                <span className="text-meta font-medium text-down tabular-nums">{formatPct(-discount, { signed: true })}</span>
              </>
            )}
          </div>

          <p className="mt-1 text-meta text-ink-2">
            {direct
              ? `${kind ? `Mărimea ${direct.label}` : direct.label}: ${direct.inStock === null ? "stoc: nu există date" : "în stoc"}`
              : variants.length && variants.every((v) => v.inStock === null)
                ? `${variants.length} ${kind ? "mărimi" : "variante"}: ${variants.slice(0, 6).map((v) => v.label).join(", ")}${variants.length > 6 ? "…" : ""}`
              : !variants.length && r.sizes?.length
                ? r.sizes.length > 1 ? `Mărimi ${r.sizes[0]}–${r.sizes.at(-1)}` : `Mărimea ${r.sizes[0]}`
              : variants.length
                ? `${variants.length} ${kind ? "mărimi" : needsGrade(r) ? "stări" : "variante"}, ${variants.filter((v) => v.inStock !== false).length} disponibile`
                : " "}
            {trackedVariants.length > 0 && <> · urmărești {trackedVariants.map((v) => v.label).join(", ")}</>}
          </p>

          <div className="mt-auto pt-4">
            {openId ? (
              <Link
                to={`/p/${openId}`}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-body font-medium text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
              >
                <Check size={16} aria-hidden="true" />
                Urmărit · deschide
              </Link>
            ) : (
              <button
                type="button"
                aria-expanded={variants.length && !direct ? picking : undefined}
                onClick={() => {
                  if (direct) track({ url: direct.url, title: r.title, imageUrl: r.imageUrl, variant: direct.label });
                  else if (variants.length) setPicking((v) => !v);
                  // Flip, încă necitit: stările și prețurile lor apar pe pagina produsului.
                  else if (needsGrade(r)) view();
                  else track({ url: r.url, title: r.title, imageUrl: r.imageUrl });
                }}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-line-strong bg-surface-2 px-4 text-body font-medium text-ink transition-[background-color,border-color,scale] duration-150 hover:border-ink/40 hover:bg-line active:scale-[0.97]"
              >
                {direct
                  ? `Urmărește ${kind ? `mărimea ${direct.label}` : direct.label}`
                  : variants.length
                    ? picking
                      ? "Închide"
                      : kind
                        ? "Alege mărimea"
                        : needsGrade(r)
                          ? "Alege starea"
                          : "Alege varianta"
                    : needsGrade(r)
                      ? "Alege starea"
                      : "Urmărește"}
                {picking && <X size={15} aria-hidden="true" />}
              </button>
            )}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {picking && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1, transition: { duration: dur.base, ease: ease.out } }}
              exit={{ height: 0, opacity: 0, transition: { duration: dur.fast } }}
              className="overflow-hidden border-t border-line"
            >
              <SizePicker
                product={r}
                query={query}
                tracked={tracked}
                onBack={() => setPicking(false)}
                onChoose={(v) => {
                  const k = sizeKey(v.url);
                  const existing = k ? tracked.get(k) : undefined;
                  if (existing) navigate(`/p/${existing}`);
                  else track({ url: v.url, title: r.title, imageUrl: r.imageUrl, variant: v.label });
                  setPicking(false);
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </article>
    </li>
  );
}
