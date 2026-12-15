import { HONESTY, LIVE_STORES, STORE_NAME, StoreCode, type StoreHonesty, type VerdictCode } from "@tagwatch/shared";
import { ArrowLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router";
import { useStoreHonesty, useStoresHonesty } from "@/api/queries";
import { formatPct } from "@/lib/format";
import { VERDICT_META } from "@/lib/verdict-copy";
import { NotFound } from "./NotFound";

/** Verdictele unei reduceri verificate, de la cea mai bună la cea mai proastă. */
const CHECKED: VerdictCode[] = ["REALA", "EXAGERATA", "UMFLATA", "FALSA"];

const nf1 = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat("ro-RO");

/** „1 reducere”, „2 reduceri”, „20 de reduceri”. */
function plural(n: number, one: string, few: string): string {
  if (n === 1) return `1 ${one}`;
  const rest = n % 100;
  return `${nf0.format(n)} ${n === 0 || (rest >= 1 && rest <= 19) ? "" : "de "}${few}`;
}

/** Ordinea alfabetică: lista nu clasează magazinele, fiecare se citește pe pagina lui. */
const byName = (a: StoreHonesty, b: StoreHonesty) => STORE_NAME[a.store].localeCompare(STORE_NAME[b.store], "ro");

/** Pagina „Magazinele”: fiecare magazin citit, cu partea reducerilor lui care au fost reale. */
export function StoresIndex() {
  const { data, isPending, isError } = useStoresHonesty();
  const scores = [...(data ?? [])].sort(byName);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header>
        <h1 className="text-[28px] font-medium leading-tight tracking-[-0.03em] text-ink sm:text-4xl">
          Cât de reale sunt reducerile fiecărui magazin
        </h1>
        <p className="mt-3 max-w-[68ch] text-body leading-6 text-ink-2">
          Pentru fiecare reducere anunțată la produsele urmărite, comparăm prețul redus cu cel mai mic preț din cele 30 de
          zile de dinainte, cum cere legea. Aici vezi, pe magazine, cum au ieșit reducerile din ultimul an. Nu primim bani
          de la niciun magazin.
        </p>
      </header>

      {isError && <p className="text-body text-up">Scorurile nu s-au putut încărca. Încearcă din nou.</p>}
      {isPending ? (
        <ul className="grid gap-3 sm:grid-cols-2" aria-label="Se încarcă">
          {LIVE_STORES.slice(0, 6).map((s) => (
            <li key={s} className="h-[104px] animate-pulse rounded-lg border border-line bg-surface" />
          ))}
        </ul>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {scores.map((s) => (
            <li key={s.store}>
              <StoreRow s={s} />
            </li>
          ))}
        </ul>
      )}

      <Method />
    </div>
  );
}

function StoreRow({ s }: { s: StoreHonesty }) {
  return (
    <Link
      to={`/magazine/${s.store}`}
      className="group flex h-full items-center gap-4 rounded-lg border border-line bg-surface p-4 transition-colors duration-150 hover:border-line-strong hover:bg-surface-2 sm:p-5"
    >
      <div className="min-w-0 flex-1">
        <p className="text-lg font-medium tracking-[-0.02em] text-ink">{STORE_NAME[s.store]}</p>
        <p className="mt-1 text-meta text-ink-2">
          {s.realShare != null
            ? `${formatPct(s.realShare)} reale, din ${plural(s.checked, "reducere verificată", "reduceri verificate")}`
            : s.checked > 0
              ? `${plural(s.checked, "reducere verificată", "reduceri verificate")} până acum; dăm un procent de la ${HONESTY.minChecked}`
              : s.discounts > 0
                ? `${plural(s.discounts, "reducere văzută", "reduceri văzute")}, încă fără destul istoric`
                : "Încă strângem istoric"}
        </p>
        {s.realShare != null && <ShareBar s={s} className="mt-3" />}
      </div>
      <ChevronRight size={18} className="shrink-0 text-ink-2 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}

/** Bara reducerilor verificate, pe verdicte. Numerele sunt și în text, bara doar le arată. */
function ShareBar({ s, className }: { s: StoreHonesty; className?: string }) {
  return (
    <div className={`flex h-2 w-full gap-0.5 overflow-hidden rounded-full ${className ?? ""}`} aria-hidden="true">
      {CHECKED.filter((c) => s.counts[c]).map((c) => (
        <span key={c} style={{ flexGrow: s.counts[c], background: VERDICT_META[c].color }} className="h-full first:rounded-l-full last:rounded-r-full" />
      ))}
    </div>
  );
}

/** Pagina unui magazin: cum au ieșit reducerile lui, cât de des schimbă prețul și cât scade de fapt. */
export function StoreHonestyPage() {
  const { code = "" } = useParams();
  const known = StoreCode.safeParse(code);
  const { data: s, isPending, isError, error } = useStoreHonesty(code);
  if (!known.success || (isError && "status" in error && error.status === 404)) return <NotFound />;
  const name = STORE_NAME[known.data];

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <Link to="/magazine" className="inline-flex w-fit items-center gap-1.5 text-meta text-ink-2 transition-colors duration-150 hover:text-ink">
        <ArrowLeft size={15} aria-hidden="true" />
        Toate magazinele
      </Link>
      <header>
        <h1 className="text-[28px] font-medium leading-tight tracking-[-0.03em] text-ink sm:text-4xl">{name}</h1>
        <p className="mt-2 text-body text-ink-2">Reducerile din ultimul an, verificate pe produsele urmărite în Tagwatch.</p>
      </header>

      {isError && <p className="text-body text-up">Scorul nu s-a putut încărca. Încearcă din nou.</p>}
      {isPending && <div className="h-56 animate-pulse rounded-lg border border-line bg-surface" aria-label="Se încarcă" />}
      {s && (
        <>
          <Verdicts s={s} name={name} />
          <section aria-labelledby="prices" className="grid gap-3 sm:grid-cols-3">
            <h2 id="prices" className="sr-only">
              Prețurile
            </h2>
            <Figure
              label="Reducerea anunțată, în medie"
              value={s.avgAdvertisedPct != null ? formatPct(s.avgAdvertisedPct) : "—"}
              note={
                s.avgRealPct != null
                  ? `De fapt, prețul a scăzut în medie cu ${formatPct(Math.max(s.avgRealPct, 0))} față de cel obișnuit.`
                  : "Apare odată cu procentul reducerilor reale."
              }
            />
            <Figure
              label="Schimbări de preț pe lună"
              value={s.changesPer30 != null ? nf1.format(s.changesPer30) : "—"}
              note={
                s.changesPer30 != null
                  ? "La un produs, în medie, pe 30 de zile."
                  : `Apare după ${HONESTY.minTrackedDays} de zile de urmărire.`
              }
            />
            <Figure
              label="Zile cu preț tăiat"
              value={s.discountedShare != null ? formatPct(s.discountedShare) : "—"}
              note={s.discountedShare != null ? "Din zilele în care am citit prețul, cât timp a fost afișată o reducere." : "Încă n-am citit prețuri."}
            />
          </section>
          <p className="text-meta text-ink-2">
            Din {plural(s.products, "produs nou", "produse noi")}, {plural(s.trackedDays, "zi", "zile")} de prețuri. Recalculat la
            câteva ore; ultima dată{" "}
            {new Date(s.computedAt).toLocaleString("ro-RO", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.
          </p>
        </>
      )}
      <Method />
    </div>
  );
}

function Verdicts({ s, name }: { s: StoreHonesty; name: string }) {
  const waiting = s.counts.DATE_INSUFICIENTE;
  return (
    <section aria-labelledby="verdicts" className="rounded-lg border border-line bg-surface p-5 sm:p-6">
      <h2 id="verdicts" className="text-meta text-ink-2">
        Reducerile verificate
      </h2>
      {s.realShare != null ? (
        <p className="mt-2 text-ink">
          <span className="text-5xl font-medium tracking-[-0.04em] tabular-nums">{formatPct(s.realShare)}</span>
          <span className="ml-3 text-lead text-ink-2">au fost reale</span>
        </p>
      ) : (
        <div className="mt-2">
          <p className="text-2xl font-medium tracking-[-0.02em] text-ink">Încă strângem istoric</p>
          <p className="mt-2 max-w-[62ch] text-body leading-6 text-ink-2">
            O reducere se poate verifica abia când știm prețul produsului din cele 90 de zile de dinaintea ei. Dăm un procent
            pentru {name} de la {HONESTY.minChecked} reduceri verificate;{" "}
            {s.checked === 0
              ? "până acum n-avem niciuna."
              : `până acum ${s.checked === 1 ? "e" : "sunt"} ${plural(s.checked, "reducere verificată", "reduceri verificate")}.`}
          </p>
        </div>
      )}

      {s.checked > 0 && (
        <>
          <ShareBar s={s} className="mt-5 h-3" />
          <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {CHECKED.map((c) => {
              const meta = VERDICT_META[c];
              const Icon = meta.icon;
              return (
                <li key={c} className="flex items-center gap-2 text-body text-ink">
                  <Icon size={16} style={{ color: meta.color }} aria-hidden="true" />
                  <span className="flex-1">{meta.label}</span>
                  <span className="tabular-nums text-ink-2">{nf0.format(s.counts[c])}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {waiting > 0 && (
        <p className="mt-4 text-meta text-ink-2">
          Încă {plural(waiting, "reducere", "reduceri")} fără destul istoric înainte, deci fără verdict.
        </p>
      )}
    </section>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface p-5">
      <p className="text-meta text-ink-2">{label}</p>
      <p className="mt-1 text-figure font-medium tracking-[-0.02em] text-ink tabular-nums">{value}</p>
      <p className="mt-2 text-meta leading-5 text-ink-2">{note}</p>
    </div>
  );
}

const TERMS: [VerdictCode, ReactNode][] = [
  ["REALA", "Prețul redus e sub cel mai mic preț din cele 30 de zile de dinainte și sub prețul obișnuit."],
  ["EXAGERATA", "Prețul chiar a scăzut, dar mai puțin de jumătate din cât anunță magazinul."],
  ["UMFLATA", "Prețul a fost urcat înainte, iar „reducerea” doar l-a adus înapoi la cel obișnuit."],
  ["FALSA", "Prețul redus nu e sub cel mai mic preț din cele 30 de zile de dinainte."],
];

function Method() {
  return (
    <section aria-labelledby="method" className="rounded-lg border border-line bg-surface p-5 sm:p-6">
      <h2 id="method" className="text-lg font-medium tracking-[-0.02em] text-ink">
        Cum calculăm
      </h2>
      <dl className="mt-4 flex flex-col gap-3">
        {TERMS.map(([code, text]) => (
          <div key={code} className="grid gap-x-6 gap-y-1 sm:grid-cols-[11rem_1fr]">
            <dt className="text-body font-medium text-ink">{VERDICT_META[code].label}</dt>
            <dd className="text-body leading-6 text-ink-2">{text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-meta leading-5 text-ink-2">
        Fiecare reducere se judecă o singură dată, din prima ei zi. Numărăm doar produsele noi (nu resigilate sau
        recondiționate) urmărite de cineva în Tagwatch, deci nu tot ce vinde magazinul. Prețul obișnuit e mediana prețurilor
        din zilele 31–90 dinaintea reducerii.
      </p>
    </section>
  );
}
