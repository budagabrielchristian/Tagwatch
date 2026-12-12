import { needsGrade, parseProductUrl, type StoreOffer } from "@tagwatch/shared";
import { ArrowUpRight, Plus } from "lucide-react";
import { NO_DATA, retryText, stockText } from "@/lib/availability";
import { cn } from "@/lib/cn";
import { formatMoney, formatRelative } from "@/lib/format";
import { productKey } from "@/api/queries";
import { ConditionBadge } from "./ConditionBadge";
import { STORE_NAME } from "./StoreChip";

/** Se poate cumpăra acum, după ce știm: are preț, nu e fără stoc, magazinul a răspuns. */
const buyable = (o: StoreOffer) => o.state === "ok" && o.priceBani != null && o.inStock !== false;

/** Cele care se pot cumpăra, de la cea mai ieftină; apoi fără stoc, fără date și scoase de pe site. */
export function sortOffers(offers: StoreOffer[]): StoreOffer[] {
  const rank = (o: StoreOffer) => (buyable(o) ? 0 : o.state === "ok" ? 1 : o.state === "blocked" ? 2 : 3);
  return [...offers].sort((a, b) => rank(a) - rank(b) || (a.priceBani ?? Infinity) - (b.priceBani ?? Infinity));
}

const isNew = (o: StoreOffer) => !o.condition || o.condition === "new";

/** Urmărește deja oferta? După magazin, ID și stare, din link: starea aleasă are alt produs decât pagina Flip. */
const follows = (o: StoreOffer, following: Set<string>) => {
  const parsed = parseProductUrl(o.url);
  return parsed != null && following.has(productKey(parsed));
};

/** Un dispozitiv Flip încă necitit: nu știm stările, deci n-avem ce urmări. */
const unpicked = (o: StoreOffer) => {
  const parsed = parseProductUrl(o.url);
  return parsed != null && needsGrade(parsed);
};

/**
 * Cel mai ieftin magazin în stoc, dacă e altul decât cel urmărit și chiar mai ieftin. Lângă un produs nou contează
 * doar cele noi: unul folosit e mai ieftin din alt motiv.
 */
export function cheaperElsewhere(offers: StoreOffer[]): StoreOffer | null {
  const own = offers.find((o) => o.tracked);
  const best = sortOffers(own && isNew(own) ? offers.filter(isNew) : offers)[0];
  if (!best || best.tracked || !buyable(best)) return null;
  if (own && buyable(own) && own.priceBani! <= best.priceBani!) return null;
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
  following = new Set<string>(),
  onTrackAll,
  trackingAll = false,
}: {
  offers: StoreOffer[];
  /** La produsele demonstrative magazinele nu au pagini reale, deci nu le legăm. */
  demo: boolean;
  variant: string | null;
  /** Produsele pe care le urmărește deja utilizatorul (`productKey`), ca să le marcăm. */
  following?: Set<string>;
  /** Urmărește produsul și în magazinele încă neurmărite. */
  onTrackAll?: (offers: StoreOffer[]) => void;
  trackingAll?: boolean;
}) {
  const byName = offers.some((o) => o.match === "name");
  const notFollowed = offers.filter((o) => o.productId && !o.tracked && !follows(o, following) && !unpicked(o));
  const mixed = offers.some((o) => !isNew(o));
  const sorted = sortOffers(offers);
  const own = offers.find((o) => o.tracked);
  const ownPrice = own && buyable(own) ? own.priceBani : null;
  // Eticheta e doar pentru produse noi: un recondiționat e mai ieftin fiindcă e folosit.
  const cheapest = sorted.find((o) => isNew(o) && buyable(o)) ?? null;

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
            {byName
              ? "Același model, găsit după nume (marcă, model, memorie). Verifică numele înainte să cumperi."
              : `${variant ? `${variant[0]!.toUpperCase()}${variant.slice(1)}, găsită` : "Același produs, găsit"} după codul de bare`}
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
            const diff = ownPrice != null && buyable(o) && !o.tracked ? o.priceBani! - ownPrice : null;
            const best = o === cheapest && offers.length > 1;
            const Row = demo ? "div" : "a";
            return (
              <li key={o.productId ?? o.store} className="border-b border-line last:border-b-0">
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
                      {(o.tracked || follows(o, following)) && (
                        <span className="inline-flex h-5 items-center rounded-md bg-surface-2 px-1.5 text-[12px] font-medium text-ink-2">
                          {o.tracked ? "pagina asta" : "urmărit"}
                        </span>
                      )}
                      <ConditionBadge condition={o.condition} grade={o.grade} />
                      {best && (
                        <span className="inline-flex h-5 items-center rounded-md bg-down/15 px-1.5 text-[12px] font-medium text-down">
                          {mixed ? "cel mai mic preț la nou" : "cel mai mic preț"}
                        </span>
                      )}
                    </span>
                    {o.match === "name" && o.title && (
                      <span className="mt-0.5 block truncate text-[13px] text-ink" title={o.title}>
                        {o.title}
                      </span>
                    )}
                    <span className="mt-0.5 block text-[13px] text-ink-2">
                      {o.state === "blocked" ? (
                        <span className="text-warn">{retryText(o.retryAt)}</span>
                      ) : o.state === "gone" ? (
                        "nu se mai vinde"
                      ) : (
                        <>
                          {stockText(o.inStock)}
                          {o.lastCheckedAt && <> · verificat {formatRelative(o.lastCheckedAt)}</>}
                        </>
                      )}
                    </span>
                  </span>

                  <span className="text-right">
                    <span className={cn("block text-[17px] font-medium tabular-nums", buyable(o) ? "text-ink" : "text-ink-2")}>
                      {o.state === "gone"
                        ? "—"
                        : o.priceBani != null
                          ? formatMoney(o.priceBani, o.currency)
                          : o.lastPriceBani != null
                            ? formatMoney(o.lastPriceBani, o.currency)
                            : o.inStock === false
                              ? "fără stoc"
                              : NO_DATA}
                    </span>
                    {o.state !== "gone" && o.priceBani == null && o.lastPriceBani != null && (
                      <span className="block text-[13px] text-ink-2">ultimul preț</span>
                    )}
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
      {onTrackAll && !demo && notFollowed.length > 0 && byName && (
        <button
          type="button"
          disabled={trackingAll}
          onClick={() => onTrackAll(notFollowed)}
          className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong px-4 text-[14px] font-medium text-ink transition-[background-color,translate] duration-150 hover:bg-surface-2 disabled:opacity-60 pointer-fine:hover:-translate-y-px"
        >
          <Plus size={16} aria-hidden="true" />
          {trackingAll
            ? "Le adăugăm…"
            : notFollowed.length === 1
              ? `Urmărește-l și la ${STORE_NAME[notFollowed[0]!.store]}`
              : `Urmărește-l și în celelalte ${notFollowed.length} magazine`}
        </button>
      )}
      <p className="mt-3 text-[13px] text-ink-2">
        Linkurile duc direct la magazin. Nu primim comision de la niciun magazin.
      </p>
    </section>
  );
}
