import { isProfane, needsGrade, parseProductUrl, PROFANITY_WARNING, sizeKindFor, titleFromUrl, type SearchResult } from "@tagwatch/shared";
import { useSettings } from "@/api/auth";
import { ArrowLeft, ArrowRight, Check, Link2, OctagonAlert, LoaderCircle, Plus, Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { useNavigate } from "react-router";
import { productKey, useOpenProduct, usePreview, useSearch } from "@/api/queries";
import { PENDING_SEARCH_KEY } from "./LockedSearch";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import { pressTap } from "@/motion/presets";
import { dur, ease, spring } from "@/motion/tokens";
import { toast } from "sonner";
import { ConditionBadge } from "./ConditionBadge";
import { ProductPhoto } from "./ProductPhoto";
import { STORE_NAME } from "./StoreChip";

export interface SearchPick {
  url: string;
  title?: string;
  imageUrl?: string | null;
  /** Mărimea aleasă, când produsul are mărimi; `url` e atunci linkul mărimii. */
  variant?: string;
}

interface ProductSearchProps {
  /** Produsele urmărite deja, după cheia stabilă: rezultatul lor deschide produsul în loc să-l adauge. */
  tracked: Map<string, string>;
  onTrack: (pick: SearchPick, from: DOMRect) => void;
  onOpen: (id: string) => void;
  inputRef?: Ref<HTMLInputElement>;
  /** Varianta mică, din antet. */
  compact?: boolean;
}

const fold = (c: string) => c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Cuvintele căutate, îngroșate în titlu. Litera cu diacritice rămâne una singură, așa că pozițiile se potrivesc. */
function Highlight({ text, query }: { text: string; query: string }): ReactNode {
  const words = fold(query).split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return text;
  const chars = [...text];
  const folded = chars.map(fold).join("");
  const on = new Array<boolean>(chars.length).fill(false);
  for (const w of words) {
    for (let i = folded.indexOf(w); i !== -1; i = folded.indexOf(w, i + 1)) {
      for (let j = i; j < i + w.length; j++) on[j] = true;
    }
  }
  const parts: { t: string; on: boolean }[] = [];
  chars.forEach((c, i) => {
    const last = parts.at(-1);
    if (last && last.on === on[i]) last.t += c;
    else parts.push({ t: c, on: on[i]! });
  });
  return parts.map((p, i) =>
    p.on ? (
      <mark key={i} className="bg-transparent font-semibold text-ink">
        {p.t}
      </mark>
    ) : (
      <Fragment key={i}>{p.t}</Fragment>
    ),
  );
}

/**
 * Căutarea după numele produsului, în magazinele pe care le putem citi (combobox ARIA).
 * Un link lipit merge și el: devine un singur rezultat, „Urmărește produsul din link”.
 */
export function ProductSearch({ tracked, onTrack, onOpen, inputRef, compact = false }: ProductSearchProps) {
  const id = useId();
  // Textul scris ca vizitator, înainte de cont, se reia o singură dată în căutarea mare.
  const [initial] = useState(() => {
    if (compact) return "";
    try {
      const v = sessionStorage.getItem(PENDING_SEARCH_KEY) ?? "";
      sessionStorage.removeItem(PENDING_SEARCH_KEY);
      return v;
    } catch {
      return "";
    }
  });
  const [value, setValue] = useState(initial);
  const [term, setTerm] = useState(initial);
  const [open, setOpen] = useState(Boolean(initial));
  const [active, setActive] = useState(0);
  /** A ales un rezultat cu săgețile: Enter îl deschide; altfel Enter arată toate rezultatele. */
  const [picked, setPicked] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const localInput = useRef<HTMLInputElement | null>(null);

  // Doherty: căutăm după o pauză scurtă de tastare, nu la fiecare literă.
  useEffect(() => {
    const t = setTimeout(() => setTerm(value), 160);
    return () => clearTimeout(t);
  }, [value]);

  const link = parseProductUrl(value.trim());
  // Cuvintele vulgare nu pleacă spre server: bara arată un avertisment în loc de rezultate.
  const rude = !link && isProfane(value);
  const search = useSearch(link || rude || isProfane(term) ? "" : term);
  // Un link fără mărime aleasă: întrebăm ce știm despre el, ca să cerem mărimea dacă produsul are.
  const preview = usePreview(link && !link.externalId.includes(":") ? link.canonicalUrl : null);
  /** Produsul pentru care se alege mărimea; null cât timp se vede lista de rezultate. */
  const [sizing, setSizing] = useState<SearchResult | null>(null);
  const navigate = useNavigate();
  const openProduct = useOpenProduct();
  /** Toate rezultatele, cu filtre, pe pagina de căutare. */
  const showAll = () => {
    const q = value.trim();
    if (q.length < 2) return;
    if (rude) {
      setOpen(true);
      toast.warning(PROFANITY_WARNING);
      return;
    }
    reset();
    localInput.current?.blur();
    navigate(`/cautare?q=${encodeURIComponent(q)}`);
  };
  const results: SearchResult[] = useMemo(() => (link || rude ? [] : (search.data ?? [])), [link, rude, search.data]);
  const count = link ? 1 : results.length;
  const short = !link && value.trim().length < 2;
  const showPanel = open && !short;

  useEffect(() => {
    setActive(0);
    setPicked(false);
  }, [term, link?.externalId]);
  useEffect(() => setSizing(null), [value]);

  // Un clic în afara câmpului închide lista.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const reset = () => {
    setValue("");
    setTerm("");
    setOpen(false);
    setSizing(null);
  };

  const choose = (index: number) => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${index}"] [data-thumb]`);
    const from = (el ?? rootRef.current!).getBoundingClientRect();
    const r = link ? preview.data : results[index];
    // Un rezultat după nume deschide pagina produsului: acolo vezi prețul și verdictul, apoi decizi dacă îl urmărești.
    if (!link) {
      if (!r) return;
      const existing = tracked.get(productKey(r));
      if (existing) onOpen(existing);
      else if (!openProduct.isPending) {
        openProduct.mutate(r, { onSuccess: ({ id }) => onOpen(id), onError: (e) => toast.error(e.message) });
      }
      reset();
      return;
    }
    // Un produs cu mărimi se urmărește pe mărime: întâi alegi mărimea.
    if (r?.variants?.length) {
      setSizing(r);
      return;
    }
    // Flip: fiecare stare are prețul ei, iar cât nu le știm, deschidem pagina, unde se alege.
    if (needsGrade(link)) {
      const pick: SearchResult = r ?? {
        store: link.store,
        externalId: link.externalId,
        url: link!.canonicalUrl,
        title: titleFromUrl(link!.canonicalUrl) ?? "Produs",
        priceBani: null,
        listPriceBani: null,
        currency: "RON",
        imageUrl: null,
        category: null,
        color: null,
      };
      openProduct.mutate(pick, { onSuccess: ({ id }) => onOpen(id), onError: (e) => toast.error(e.message) });
      reset();
      return;
    }
    const existing = tracked.get(productKey(link));
    if (existing) onOpen(existing);
    else onTrack({ url: value.trim() }, from);
    reset();
  };

  const chooseSize = (r: SearchResult, v: NonNullable<SearchResult["variants"]>[number], from: DOMRect) => {
    const key = sizeKey(v.url);
    const existing = key ? tracked.get(key) : undefined;
    if (existing) onOpen(existing);
    else onTrack({ url: v.url, title: r.title, imageUrl: r.imageUrl, variant: v.label }, from);
    reset();
  };

  const optionId = (i: number) => `${id}-opt-${i}`;

  return (
    <div ref={rootRef} className="relative">
      <label
        htmlFor={id}
        className={compact ? "sr-only" : "mb-2 block text-left text-meta font-medium leading-5 text-ink/75"}
      >
        Numele produsului sau linkul lui
      </label>
      <div
        className={cn(
          "flex items-center gap-2 border focus-within:ring-4",
          rude ? "!border-up focus-within:ring-up/25" : "focus-within:border-link focus-within:ring-accent/25",
          compact
            ? "h-11 rounded-xl border-white/12 bg-white/[0.06] pl-3.5 pr-1.5 hover:bg-white/[0.09]"
            : "h-16 rounded-2xl border-line-strong bg-surface pl-5 pr-2 shadow-[0_24px_60px_-28px_rgb(47_91_245/0.7)]",
        )}
      >
        <Search size={compact ? 17 : 20} className="shrink-0 text-ink-2" aria-hidden="true" />
        <input
          ref={(el) => {
            localInput.current = el;
            if (typeof inputRef === "function") inputRef(el);
            else if (inputRef) (inputRef as { current: HTMLInputElement | null }).current = el;
          }}
          id={id}
          type="search"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={showPanel && count > 0 && (picked || link) ? optionId(active) : undefined}
          aria-describedby={`${id}-hint`}
          aria-invalid={rude || undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={compact ? "Caută un produs" : "căști, televizor 55 inch…"}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && count) {
              e.preventDefault();
              setOpen(true);
              setActive((a) => (picked ? (a + 1) % count : 0));
              setPicked(true);
            } else if (e.key === "ArrowUp" && count) {
              e.preventDefault();
              setActive((a) => (picked ? (a - 1 + count) % count : count - 1));
              setPicked(true);
            } else if (e.key === "Enter" && !sizing && (link || (picked && showPanel && count))) {
              // Un link lipit sau un rezultat ales cu săgețile.
              e.preventDefault();
              choose(link ? 0 : active);
            } else if (e.key === "Enter" && !sizing && !link) {
              // Altfel, Enter caută: toate rezultatele, cu filtre.
              e.preventDefault();
              showAll();
            } else if (e.key === "Escape") {
              if (sizing) setSizing(null);
              else if (open) setOpen(false);
              else setValue("");
            }
          }}
          className={cn(
            "h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-2 [&::-webkit-search-cancel-button]:hidden",
            compact ? "text-body" : "text-lead",
          )}
        />
        {value && (
          <button
            type="button"
            aria-label="Golește căutarea"
            onClick={() => {
              setValue("");
              setTerm("");
            }}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
        {!value && (
          <kbd className="mr-1 hidden h-6 items-center rounded-md border border-line px-1.5 font-mono text-xs text-ink-2 sm:inline-flex">
            /
          </kbd>
        )}
        {!compact && (
        <motion.button
          type="button"
          whileTap={pressTap}
          onClick={() => {
            if (link && showPanel && !sizing) choose(active);
            else if (!link && value.trim().length >= 2) showAll();
            else {
              localInput.current?.focus();
              setOpen(true);
            }
          }}
          className="inline-flex h-12 shrink-0 items-center rounded-xl bg-accent px-5 text-body font-medium text-on-accent transition-[background-color,translate] duration-[120ms] hover:bg-[color-mix(in_srgb,var(--c-accent)_86%,var(--c-ink))] hover:duration-150 pointer-fine:hover:-translate-y-px max-[420px]:px-4"
        >
          {link && showPanel && !sizing ? "Urmărește" : "Caută"}
        </motion.button>
        )}
      </div>
      <p id={`${id}-hint`} className="sr-only">
        Scrie numele produsului și apasă Enter pentru toate rezultatele, sau alege unul din listă cu săgețile ca să-i
        deschizi pagina. Un link de produs lipit se urmărește direct.
      </p>

      <AnimatePresence>
        {showPanel && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: spring.punchy }}
            exit={{ opacity: 0, y: -6, scale: 0.98, transition: { duration: dur.fast, ease: ease.in } }}
            style={{ transformOrigin: "top center" }}
            className={cn(
              "z-50 mt-2 overflow-hidden rounded-lg border border-line bg-surface text-left shadow-pop",
              compact
                ? "fixed inset-x-3 top-[64px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:w-[min(560px,calc(100vw-48px))]"
                : "absolute inset-x-0 top-full",
            )}
          >
            {sizing ? (
              <SizePicker
                product={sizing}
                query={term}
                tracked={tracked}
                onBack={() => {
                  setSizing(null);
                  localInput.current?.focus();
                }}
                onChoose={(v, from) => chooseSize(sizing, v, from)}
              />
            ) : (
            <ul
              ref={listRef}
              id={`${id}-list`}
              role="listbox"
              aria-label="Rezultate"
              className="max-h-[min(440px,60vh)] overflow-y-auto overscroll-contain p-2"
            >
              {link && (
                <Option id={optionId(0)} index={0} active={active === 0} onHover={setActive} onChoose={choose}>
                  <span data-thumb className="photo-empty flex h-14 w-[72px] shrink-0 items-center justify-center rounded-xl text-ink-2">
                    <Link2 size={18} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-medium text-ink">
                      {preview.data?.title ?? "Urmărește produsul din link"}
                    </span>
                    <span className="block text-meta text-ink-2">
                      {STORE_NAME[link.store]}
                      {preview.data?.variants?.length ? ` · ${preview.data.variants.length} ${sizeKindFor(preview.data.category) ? "mărimi" : "variante"}` : ""}
                    </span>
                  </span>
                  <Action tracked={tracked.has(productKey(link))} sized={Boolean(preview.data?.variants?.length)} />
                </Option>
              )}

              {!link &&
                results.map((r, i) => (
                  <Option key={productKey(r)} id={optionId(i)} index={i} active={picked && active === i} onHover={setActive} onChoose={choose}>
                    <span data-thumb className="h-14 w-[72px] shrink-0 overflow-hidden rounded-xl">
                      <ProductPhoto src={r.imageUrl} fallback={<span className="photo-empty block h-full w-full" />} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 text-body text-ink/85">
                        <Highlight text={r.title} query={term} />
                      </span>
                      <span className="mt-0.5 block text-meta text-ink-2">
                        {STORE_NAME[r.store]}
                        <ConditionBadge condition={r.condition} className="ml-2 align-middle" />
                        {r.variants?.length ? ` · ${r.variants.length} ${sizeKindFor(r.category) ? "mărimi" : "variante"}` : ""}
                        {r.priceBani != null && (
                          <>
                            {" · "}
                            <span className="font-medium text-ink tabular-nums">{formatMoney(r.priceBani, r.currency)}</span>
                          </>
                        )}
                        {r.priceBani == null && r.lastPriceBani != null && (
                          <> · <span className="tabular-nums">{formatMoney(r.lastPriceBani, r.currency)}</span>, fără stoc</>
                        )}
                      </span>
                    </span>
                    <Action tracked={tracked.has(productKey(r))} open />
                  </Option>
                ))}

              {rude && (
                <li className="flex items-start gap-2.5 px-3 py-4 text-body text-up" role="alert">
                  <OctagonAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                  {PROFANITY_WARNING}
                </li>
              )}
              {!link && !rude && search.isFetching && results.length === 0 && (
                <li className="flex items-center gap-2 px-3 py-4 text-body text-ink-2" role="presentation">
                  <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                  Căutăm în cele 10 magazine
                </li>
              )}
              {!link && !rude && !search.isFetching && search.isSuccess && results.length === 0 && (
                <li className="px-3 py-4 text-body text-ink-2" role="presentation">
                  Niciun produs găsit pentru „{term.trim()}”. Încearcă alte cuvinte sau lipește linkul produsului.
                </li>
              )}
              {!link && !rude && search.isError && (
                <li className="px-3 py-4 text-body text-up" role="presentation">
                  Căutarea n-a mers. Încearcă din nou.
                </li>
              )}
            </ul>
            )}
            {!sizing && !link && results.length > 0 && (
              <div className="border-t border-line p-2">
                <button
                  type="button"
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={showAll}
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-body font-medium text-link transition-colors duration-150 hover:bg-surface-2"
                >
                  Vezi toate rezultatele, cu filtre
                  <span className="text-meta font-normal text-ink-2">mărime, categorie, preț</span>
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Option({
  id,
  index,
  active,
  onHover,
  onChoose,
  children,
}: {
  id: string;
  index: number;
  active: boolean;
  onHover: (i: number) => void;
  onChoose: (i: number) => void;
  children: ReactNode;
}) {
  return (
    <li
      id={id}
      role="option"
      aria-selected={active}
      data-index={index}
      onPointerMove={() => !active && onHover(index)}
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => onChoose(index)}
      className={cn(
        "flex min-h-[72px] cursor-pointer items-center gap-3 rounded-xl p-2 pr-3 transition-colors duration-100",
        active && "bg-surface-2",
      )}
    >
      {children}
    </li>
  );
}

/** Cheia produsului urmărit pentru linkul unei mărimi. */
export function sizeKey(url: string): string | null {
  const parsed = parseProductUrl(url);
  return parsed ? productKey(parsed) : null;
}

/**
 * Pasul al doilea pentru un produs cu mărimi: alegi mărimea ta, iar alertele și stocul sunt ale ei.
 * O mărime epuizată se poate alege: alerta „revine în stoc” e exact pentru ea.
 */
export function SizePicker({
  product,
  query,
  tracked,
  onBack,
  onChoose,
}: {
  product: SearchResult;
  /** Ce a scris utilizatorul: o mărime din căutare („sneakers 38”) e aleasă dinainte. */
  query: string;
  tracked: Map<string, string>;
  onBack: () => void;
  onChoose: (v: NonNullable<SearchResult["variants"]>[number], from: DOMRect) => void;
}) {
  const first = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  useEffect(() => first.current?.focus(), []);
  const variants = product.variants ?? [];
  const kind = sizeKindFor(product.category);
  const profileSize = useSettings().data?.preferences.sizes[kind ?? "shoes"] ?? null;
  // Mărimea scrisă în căutare are prioritate; apoi cea din profil.
  const words = query.toLowerCase().split(/[\s,]+/);
  const fromQuery = variants.find((v) => words.includes(v.label.toLowerCase()));
  const fromProfile = kind ? variants.find((v) => v.label === profileSize) : undefined;
  const preferred = fromQuery ?? fromProfile;
  const focusIndex = preferred ? variants.indexOf(preferred) : 0;

  return (
    <div
      role="group"
      aria-labelledby={headingId}
      className="p-4"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onBack();
        }
      }}
    >
      <div className="flex items-start gap-3">
        <motion.button
          type="button"
          whileTap={pressTap}
          onClick={onBack}
          aria-label="Înapoi la rezultate"
          className="-ml-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </motion.button>
        <div className="min-w-0 pt-1">
          <p id={headingId} className="line-clamp-2 text-body font-medium text-ink">
            {kind ? "Ce mărime porți?" : "Ce variantă vrei?"}
          </p>
          <p className="mt-0.5 line-clamp-1 text-meta text-ink-2">
            {product.title} · {STORE_NAME[product.store]}
            {product.priceBani != null && <> · {formatMoney(product.priceBani, product.currency)}</>}
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2">
        {variants.map((v, i) => {
          const key = sizeKey(v.url);
          const isTracked = key ? tracked.has(key) : false;
          return (
            <motion.button
              key={v.url}
              ref={i === focusIndex ? first : undefined}
              type="button"
              whileTap={pressTap}
              onClick={(e) => onChoose(v, e.currentTarget.getBoundingClientRect())}
              aria-label={`${kind ? `Mărimea ${v.label}` : v.label}${v.inStock === false ? ", epuizată" : ""}${v === preferred ? (fromQuery ? ", din căutare" : ", mărimea ta") : ""}${isTracked ? ", urmărită deja" : ""}`}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center rounded-xl border px-2 py-1.5 transition-[border-color,background-color,translate] duration-150 pointer-fine:hover:-translate-y-px",
                isTracked
                  ? "border-link bg-surface-2"
                  : v === preferred
                    ? "border-link/70 bg-accent/15 hover:bg-accent/25"
                    : "border-line-strong hover:border-link hover:bg-surface-2",
              )}
            >
              <span className={cn("text-base font-medium tabular-nums", v.inStock !== false ? "text-ink" : "text-ink-2")}>{v.label}</span>
              <span className="text-xs leading-4 text-ink-2">
                {isTracked ? (
                  <span className="inline-flex items-center gap-0.5">
                    <Check size={12} aria-hidden="true" />
                    urmărită
                  </span>
                ) : v === preferred ? (
                  fromQuery ? "din căutare" : "mărimea ta"
                ) : v.inStock === null ? (
                  "fără date"
                ) : v.inStock ? (
                  "în stoc"
                ) : (
                  "epuizată"
                )}
              </span>
            </motion.button>
          );
        })}
      </div>

      <p className="mt-3 text-meta leading-5 text-ink-2">
        {kind
          ? "Urmărim prețul și stocul mărimii alese. La o mărime epuizată te anunțăm când revine."
          : "Fiecare variantă are prețul ei; urmărim varianta aleasă."}
        {preferred && preferred.inStock === false && " Mărimea ta e epuizată acum."}
      </p>
    </div>
  );
}

function Action({ tracked, sized = false, open = false }: { tracked: boolean; sized?: boolean; open?: boolean }) {
  return tracked ? (
    <span className="inline-flex shrink-0 items-center gap-1 text-meta font-medium text-ink-2">
      <Check size={15} aria-hidden="true" />
      Urmărit
    </span>
  ) : open ? (
    <span className="inline-flex shrink-0 items-center gap-1 text-meta font-medium text-link">
      Deschide
      <ArrowRight size={15} aria-hidden="true" />
    </span>
  ) : (
    <span className="inline-flex shrink-0 items-center gap-1 text-meta font-medium text-link">
      <Plus size={15} aria-hidden="true" />
      {sized ? "Alege" : "Urmărește"}
    </span>
  );
}
