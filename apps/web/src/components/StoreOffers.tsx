import type { StoreOffer } from "@tagwatch/shared";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatMoney, formatRelative } from "@/lib/format";
import { STORE_NAME } from "./StoreChip";

/** Ofertele în stoc, de la cea mai ieftină; cele fără stoc la final. */
export function sortOffers(offers: StoreOffer[]): StoreOffer[] {
  return [...offers].sort((a, b) => {
    if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
    return (a.priceBani ?? Infinity) - (b.priceBani ?? Infinity);
  });
}

/** Cel mai ieftin magazin în stoc, dacă e altul decât cel urmărit și chiar mai ieftin. */
export function cheaperElsewhere(offers: StoreOffer[]): StoreOffer | null {
  const own = offers.find((o) => o.tracked);
  const best = sortOffers(offers)[0];
  if (!best || best.tracked || !best.inStock || best.priceBani == null) return null;
  if (own?.inStock && own.priceBani != null && own.priceBani <= best.priceBani) return null;
  return best;
}

/**
 * Același produs în toate magazinele unde l-am găsit, de la cel mai ieftin.
 * Diferența e față de magazinul urmărit, ca să vezi dintr-o privire cât economisești.
 */
export function StoreOffers({
  offers,
  demo,
  variant,
}: {
  offers: StoreOffer[];
  /** La produsele demonstrative magazinele nu au pagini reale, deci nu le legăm. */
  demo: boolean;
  variant: string | null;
}) {
  const sorted = sortOffers(offers);
  const own = offers.find((o) => o.tracked);
  const ownPrice = own?.inStock ? own.priceBani : null;
  const cheapest = sorted[0]?.inStock ? sorted[0] : null;

  return (
    <section
      id="magazine"
      aria-labelledby="offers-heading"
      className="scroll-mt-24 rounded-[20px] border border-line bg-surface p-5 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="offers-heading" className="text-lg font-medium tracking-[-0.02em] text-ink">
          Prețul în magazine
        </h2>
        {offers.length > 1 && (
        <p className="text-[13px] text-ink-2">
          {variant ? `${variant[0]!.toUpperCase()}${variant.slice(1)}, găsită` : "Același produs, găsit"} după codul de bare
        </p>
        )}
      </div>

      {offers.length < 2 ? (
        <p className="py-6 text-center text-[15px] text-ink-2">
          Nu l-am găsit încă în alte magazine. Îl căutăm zilnic în magazinele pe care le putem verifica.
        </p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {sorted.map((o) => {
            const diff = ownPrice != null && o.priceBani != null && !o.tracked ? o.priceBani - ownPrice : null;
            const best = o === cheapest && offers.length > 1;
            const Row = demo ? "div" : "a";
            return (
              <li key={o.store} className="border-b border-line last:border-b-0">
                <Row
                  {...(demo ? {} : { href: o.url, target: "_blank", rel: "noopener noreferrer" })}
                  className={cn(
                    "grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 rounded-xl px-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto_7rem]",
                    !demo && "group transition-colors duration-150 hover:bg-surface-2",
                  )}
                >
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-[15px] font-medium text-ink">{STORE_NAME[o.store]}</span>
                      {o.tracked && (
                        <span className="inline-flex h-5 items-center rounded-md bg-surface-2 px-1.5 text-[12px] font-medium text-ink-2">
                          urmărit
                        </span>
                      )}
                      {best && (
                        <span className="inline-flex h-5 items-center rounded-md bg-down/15 px-1.5 text-[12px] font-medium text-down">
                          cel mai mic preț
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-ink-2">
                      {o.inStock ? "în stoc" : "fără stoc"}
                      {o.lastCheckedAt && <> · verificat {formatRelative(o.lastCheckedAt)}</>}
                    </span>
                  </span>

                  <span className="text-right">
                    <span className={cn("block text-[17px] font-medium tabular-nums", o.inStock ? "text-ink" : "text-ink-2")}>
                      {o.priceBani != null ? formatMoney(o.priceBani, o.currency) : "—"}
                    </span>
                    {diff != null && diff !== 0 && (
                      <span className={cn("block text-[13px] tabular-nums", diff < 0 ? "text-down" : "text-ink-2")}>
                        {diff < 0 ? `cu ${formatMoney(-diff, o.currency)} mai ieftin` : `cu ${formatMoney(diff, o.currency)} mai scump`}
                      </span>
                    )}
                  </span>

                  <span className="col-span-2 inline-flex items-center gap-1 text-[13px] font-medium text-ink-2 sm:col-span-1 sm:justify-end">
                    {demo ? (
                      "demonstrativ"
                    ) : (
                      <>
                        <span className="transition-colors duration-150 group-hover:text-ink">Deschide</span>
                        <ArrowUpRight
                          size={14}
                          aria-hidden="true"
                          className="transition-transform duration-150 group-hover:-translate-y-px group-hover:translate-x-px"
                        />
                        <span className="sr-only">pe {STORE_NAME[o.store]}</span>
                      </>
                    )}
                  </span>
                </Row>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-[13px] text-ink-2">
        Linkurile duc direct la magazin. Nu primim comision de la niciun magazin.
      </p>
    </section>
  );
}
