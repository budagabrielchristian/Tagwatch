import type { ProductSummary } from "@tagwatch/shared";
import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { prefetchProduct, productKey } from "@/api/queries";
import { lastKnown, retryText, stockText } from "@/lib/availability";
import { cn } from "@/lib/cn";
import { formatMoney, formatRelative } from "@/lib/format";
import { useFirstTime } from "@/lib/seen";
import { referencePrice } from "@/lib/verdict-copy";
import { listItem } from "@/motion/presets";
import { spring } from "@/motion/tokens";
import { AlertControl } from "./alerts/AlertControl";
import { DropChip, PriceDelta } from "./PriceDelta";
import { ConditionBadge } from "./ConditionBadge";
import { ProductPhoto } from "./ProductPhoto";
import { STORE_NAME } from "./StoreChip";
import { VerdictBadge } from "./VerdictBadge";

interface ProductCardProps {
  product: ProductSummary;
  index: number;
  /** Staggering doar la prima încărcare din sesiune (frequency of use). */
  animateIn: boolean;
  /** Ascuns cât timp cardul zboară spre locul lui. */
  hidden?: boolean;
  /** În vitrina pentru vizitatori: fără alertă, doar produsul. */
  readOnly?: boolean;
  /** Ceva peste colțul pozei, ca focul din „Trending”. */
  badge?: ReactNode;
  /** Cel mai urmărit produs din „Trending”: un contur cald. */
  highlight?: boolean;
}

function Status({ p }: { p: ProductSummary }) {
  if (p.scrape === "queued" || p.scrape === "fetching") {
    return (
      <span className="inline-flex items-center gap-1.5">
        <LoaderCircle size={13} className="animate-spin" aria-hidden="true" />
        {p.scrape === "queued" ? "În coadă" : "Se citește prețul"}
      </span>
    );
  }
  if (p.scrape === "failed")
    return <span className="text-up">Pagina nu s-a putut citi</span>;
  if (p.scrape === "blocked") return <span className="text-warn">{retryText(p.retryAt)}</span>;
  if (p.scrape === "gone") return <span>scos de pe site</span>;
  if (p.inStock !== true) return <span>{stockText(p.inStock)}</span>;
  return (
    <span>
      {p.lastCheckedAt
        ? `verificat ${formatRelative(p.lastCheckedAt)}`
        : "neverificat"}
    </span>
  );
}

function Photo({ p, pending, eager }: { p: ProductSummary; pending: boolean; eager: boolean }) {
  return (
    <ProductPhoto
      src={p.imageUrl}
      eager={eager}
      sizes="(min-width: 1024px) 270px, (min-width: 520px) 50vw, 100vw"
      className="transition-transform duration-[400ms] ease-out group-hover:scale-[1.03] group-hover:duration-[600ms]"
      fallback={<Placeholder p={p} pending={pending} />}
    />
  );
}

function Placeholder({ p, pending }: { p: ProductSummary; pending: boolean }) {
  // Fără fotografie încă: magazinul, scris mare, ține locul. Nu un desen care imită produsul.
  return (
    <span
      className={cn(
        "photo-empty flex h-full w-full items-center justify-center font-mono text-sm text-ink-2",
        pending && "animate-pulse",
      )}
    >
      {STORE_NAME[p.store]}
    </span>
  );
}

export function ProductCard({
  product: p,
  index,
  animateIn,
  hidden,
  readOnly = false,
  badge,
  highlight = false,
}: ProductCardProps) {
  const qc = useQueryClient();
  const temp = p.id.startsWith("tmp-");
  const gone = p.scrape === "gone";
  const pending = p.scrape === "queued" || p.scrape === "fetching";
  const ref = referencePrice(p);
  const verdictKey = p.verdict
    ? `verdict:${p.id}:${p.verdict.code}:${p.verdict.since}`
    : null;
  const revealVerdict = useFirstTime(verdictKey);
  const prefetch = () => {
    if (temp) return;
    // Doherty: datele și codul paginii de detaliu pornesc la hover, înainte de click.
    void prefetchProduct(qc, p.id);
    void import("@/routes/ProductDetail");
  };

  return (
    <motion.li
      layout="position"
      transition={{ layout: spring.gentle }}
      variants={listItem}
      custom={index}
      initial={animateIn ? "hidden" : false}
      animate="shown"
      exit="exit"
      data-product-key={productKey(p)}
      style={hidden ? { opacity: 0 } : undefined}
      className="flex"
    >
      <article
        className={cn(
          "group relative flex w-full flex-col rounded-lg border border-line bg-surface p-2",
          highlight && "card-top",
          "transition-[translate,border-color,box-shadow] duration-[140ms] ease-out",
          "hover:-translate-y-0.5 hover:border-[#3b4d85] hover:shadow-[0_20px_44px_-22px_rgb(47_91_245/0.55)] hover:duration-[260ms] hover:ease-[cubic-bezier(0.34,1.7,0.64,1)]",
        )}
      >
        <div className="relative aspect-[3/2] overflow-hidden rounded-xl bg-surface-2 min-[520px]:aspect-[4/3]">
          <Photo p={p} pending={pending} eager={index < 4} />
          {badge && <div className="pointer-events-none absolute left-2 top-2">{badge}</div>}
        </div>

        <div className="flex flex-1 flex-col px-2 pb-2 pt-4">
          <p className="text-meta font-medium text-ink-2" aria-live="polite">
            {STORE_NAME[p.store]}
            {p.variant && p.condition !== "refurbished" && <> · {p.variant}</>} · <Status p={p} />
            <ConditionBadge condition={p.condition} grade={p.condition === "refurbished" ? p.variant : null} className="ml-2 align-middle" />
          </p>
          <h3 className="mt-1.5 min-h-12">
            <Link
              to={temp ? "#" : `/p/${p.id}`}
              onMouseEnter={prefetch}
              onFocus={prefetch}
              className={cn(
                "line-clamp-2 text-base font-medium leading-6 text-ink outline-none",
                "decoration-1 underline-offset-[5px] group-hover:underline focus-visible:underline",
                // Tot cardul e ținta clicului; inelul de focus îl înconjoară întreg.
                "after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-link",
              )}
            >
              {p.title}
            </Link>
          </h3>

          <div className="mt-auto flex items-end justify-between gap-2 pt-5">
            <div className="min-w-0">
              {pending && p.priceBani == null ? (
                <span
                  className="block h-7 w-28 animate-pulse rounded-md bg-surface-2"
                  aria-label="Se încarcă prețul"
                />
              ) : p.priceBani != null ? (
                <motion.span
                  layout="position"
                  transition={{ layout: spring.bouncy }}
                  className="flex items-center gap-2"
                >
                  <span className="text-figure font-medium leading-7 tracking-[-0.02em] text-ink tabular-nums">
                    {formatMoney(p.priceBani, p.currency)}
                  </span>
                  {p.previousPriceBani != null && (
                    <DropChip from={p.previousPriceBani} to={p.priceBani} />
                  )}
                </motion.span>
              ) : gone ? (
                <span className="block leading-tight">
                  <span className="block text-base font-medium leading-7 text-ink">Nu se mai vinde</span>
                  {lastKnown(p.spark) != null && (
                    <span className="block text-meta text-ink-2 tabular-nums">
                      ultimul preț {formatMoney(lastKnown(p.spark)!, p.currency)}
                    </span>
                  )}
                </span>
              ) : p.lastPriceBani != null ? (
                <span className="block leading-tight">
                  <span className="block text-figure font-medium leading-7 tracking-[-0.02em] text-ink-2 tabular-nums">
                    {formatMoney(p.lastPriceBani, p.currency)}
                  </span>
                  <span className="block text-meta text-ink-2">ultimul preț</span>
                </span>
              ) : (
                <span className="text-base leading-7 text-ink-2">Fără preț</span>
              )}
              {ref &&
                p.priceBani != null &&
                ref.bani !== p.previousPriceBani && (
                  <PriceDelta
                    from={ref.bani}
                    to={p.priceBani}
                    label={ref.short}
                    className="mt-0.5 text-meta"
                  />
                )}
            </div>
            <div className="relative z-10 -mb-1 -mr-1">
              {!temp && !readOnly && <AlertControl product={p} />}
            </div>
          </div>

          {/* Rândul verdictului e mereu acolo, ca prețurile să stea la aceeași înălțime pe tot rândul de carduri. */}
          <div className="mt-3 flex h-10 items-center border-t border-line pt-3">
            {p.verdict ? (
              <VerdictBadge code={p.verdict.code} reveal={revealVerdict} />
            ) : (
              <span className="text-meta font-medium text-ink-2">
                {pending
                  ? "Verdictul vine după prima citire"
                  : gone
                    ? "Istoricul rămâne salvat"
                    : "Nicio reducere acum"}
              </span>
            )}
          </div>
        </div>
      </article>
    </motion.li>
  );
}
