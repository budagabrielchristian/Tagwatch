import { hasGrades, needsGrade, STORE_DATA, type ProductDetail as Product, type StoreOffer, type AlertChannel, type WatchRule } from "@tagwatch/shared";
import {
  ArrowLeft,
  ArrowUpRight,
  ChartLine,
  Table2,
  Trash,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { AlertDialog } from "radix-ui";
import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useMe } from "@/api/auth";
import { ApiError } from "@/api/client";
import { toast } from "sonner";
import {
  productKey,
  useAddProduct,
  useProducts,
  useTrackOffers,
  useDeleteProduct,
  useProduct,
  useRefreshProduct,
  useTelegram,
  useUpsertWatch,
  useWatches,
} from "@/api/queries";
import { AlertForm } from "@/components/alerts/AlertForm";
import { channelsText, telegramNote } from "@/components/alerts/ChannelPicker";
import { BellButton } from "@/components/alerts/BellButton";
import { Button, IconButton } from "@/components/Button";
import { ChartTable } from "@/components/chart/ChartTable";
import { PriceChart } from "@/components/chart/PriceChart";
import { DropChip, PriceDelta } from "@/components/PriceDelta";
import { RangeToggle, type Range } from "@/components/RangeToggle";
import { RefreshButton } from "@/components/RefreshButton";
import { ConditionBadge } from "@/components/ConditionBadge";
import { ProductPhoto } from "@/components/ProductPhoto";
import { STORE_NAME } from "@/components/StoreChip";
import { StrikePrice } from "@/components/StrikePrice";
import { cheaperElsewhere, StoreOffers } from "@/components/StoreOffers";
import { VerdictCard } from "@/components/VerdictCard";
import { cn } from "@/lib/cn";
import { lastKnown, NO_DATA, retryText } from "@/lib/availability";
import { formatClock, formatMoney, formatRelative } from "@/lib/format";
import { useFirstTime } from "@/lib/seen";
import { referencePrice, VERDICT_META } from "@/lib/verdict-copy";
import { crossfade } from "@/motion/presets";
import { dur, ease } from "@/motion/tokens";

export function ProductDetail() {
  const { id = "" } = useParams();
  const { data, isLoading, isError, error } = useProduct(id);
  const { data: me } = useMe();

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4" aria-label="Se încarcă">
        <div className="h-6 w-40 animate-pulse rounded bg-surface-2" />
        <div className="h-8 w-2/3 animate-pulse rounded bg-surface-2" />
        <div className="h-72 animate-pulse rounded-lg border border-line bg-surface" />
      </div>
    );
  }
  if (isError && !me && error instanceof ApiError && error.status === 401) {
    return (
      <div className="mx-auto max-w-md rounded-lg border border-line bg-surface p-8 text-center">
        <p className="text-lg text-ink">Produsul e într-o listă privată.</p>
        <p className="mt-1 text-body text-ink-2">
          Intră în cont ca să-l vezi.
        </p>
        <Link
          to={`/conectare?next=${encodeURIComponent(`/p/${id}`)}`}
          className="mt-5 inline-flex h-11 items-center rounded-lg bg-accent px-4 text-body font-medium text-on-accent"
        >
          Intră în cont
        </Link>
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className="rounded-lg border border-line bg-surface p-8 text-center">
        <p className="text-sm text-ink">Nu am găsit produsul.</p>
        <Link
          to="/"
          className="mt-3 inline-block text-sm font-medium text-ink underline underline-offset-4"
        >
          Înapoi la produse
        </Link>
      </div>
    );
  }
  return <ProductView key={data.id} product={data} />;
}

function ProductView({ product: p }: { product: Product }) {
  const navigate = useNavigate();
  const { data: me } = useMe();
  const guest = !me;
  const refresh = useRefreshProduct(p.id);
  const del = useDeleteProduct();
  const add = useAddProduct();
  // Deschis din căutare, fără să-l urmărești: pagina oferă „Urmărește” în locul verificării și ștergerii.
  const tracked = guest || p.tracked !== false;
  // Pagina Flip fără o stare aleasă: starea se alege aici, deci lista e deschisă din start.
  const ungraded = needsGrade(p);
  const graded = hasGrades(p.store);
  const [sizing, setSizing] = useState(ungraded);
  const sized = (p.variants?.length ?? 0) > (graded ? 0 : 1);
  const track = (url: string, variant?: string) =>
    add.mutate(
      { url, title: p.title, variant },
      {
        onSuccess: (s) => {
          setSizing(false);
          toast(`Urmărești acum: ${s.title}${s.variant ? `, ${s.variant}` : ""}`, {
            description: "Îi salvăm prețul zilnic și te anunțăm când scade.",
          });
          if (s.id !== p.id) navigate(`/p/${s.id}`, { replace: true });
        },
        onError: (e) => toast.error(e.message),
      },
    );
  const upsert = useUpsertWatch();
  const { data: watches } = useWatches(!guest);
  const { data: mine } = useProducts(!guest);
  const following = new Set((mine ?? []).map(productKey));
  const trackOffers = useTrackOffers();
  const { data: telegram } = useTelegram(!guest);
  const [range, setRange] = useState<Range>("90");
  const [table, setTable] = useState(false);
  const [ring, setRing] = useState(0);
  const firstChart = useFirstTime(`chart:${p.id}`);
  const revealVerdict = useFirstTime(
    p.verdict ? `verdict:${p.id}:${p.verdict.code}:${p.verdict.since}` : null,
  );
  const pending = p.scrape === "queued" || p.scrape === "fetching";
  const blocked = p.scrape === "blocked";
  const gone = p.scrape === "gone";
  const lastPrice = lastKnown(p.history.map((d) => d.priceBani));
  const existing = watches?.find((w) => w.productId === p.id);
  const dotColor = p.verdict
    ? VERDICT_META[p.verdict.code].color
    : "var(--c-ink)";
  const ref = referencePrice(p);
  const cheaper = cheaperElsewhere(p.offers);

  /** Urmărește modelul și la celelalte magazine (și pagina asta, dacă n-o urmărește), cu alerta de aici. */
  const trackAll = (others: StoreOffer[]) => {
    const own = p.offers.find((o) => o.tracked);
    const list = !tracked && own && !ungraded ? [{ ...own, title: p.title }, ...others] : others;
    const alert = existing ? { rule: existing.rule, minDropPct: existing.minDropPct, channels: existing.channels } : null;
    trackOffers.mutate(
      { offers: list, alert },
      {
        onSuccess: (added) =>
          toast(
            added
              ? `Urmărești acum ${added} ${added === 1 ? "produs nou" : "produse noi"}${alert ? ", cu aceeași alertă" : ""}.`
              : "Le urmăreai deja.",
          ),
        onError: (e) => toast.error(e.message),
      },
    );
  };

  const saveAlert = (rule: WatchRule, minDropPct: number | null, channels: AlertChannel[]) => {
    upsert.mutate(
      { productId: p.id, rule, minDropPct, channels },
      { onError: (e) => toast.error(e.message) },
    );
    setRing((r) => r + 1);
    toast("Alerta e pornită.", {
      description:
        telegramNote(channels, telegram) ?? `Primești un mesaj pe ${channelsText(channels)} când se îndeplinește condiția.`,
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <Link
        to="/"
        className="inline-flex h-11 w-fit items-center gap-1.5 rounded-lg text-body text-ink-2 transition-colors duration-150 hover:text-ink"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {guest ? "Prima pagină" : "Produsele mele"}
      </Link>

      <header className="grid items-start gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-12">
        <div className="aspect-[4/3] overflow-hidden rounded-lg bg-surface-2">
          <ProductPhoto
            src={p.imageUrl}
            large
            eager
            fallback={
              <span className="photo-empty flex h-full w-full items-center justify-center font-mono text-sm text-ink-2">
                {STORE_NAME[p.store]}
              </span>
            }
          />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <p className="text-meta font-medium text-ink-2" aria-live="polite">
            {STORE_NAME[p.store]} ·{" "}
            {p.variant && !graded && <>{p.variant} · </>}
            {pending
              ? "se verifică acum"
              : gone
                ? "scos de pe site"
                : p.lastCheckedAt
                  ? `verificat ${formatRelative(p.lastCheckedAt)}`
                  : "neverificat"}
            {blocked && <span className="text-warn"> · {retryText(p.retryAt)}</span>}
          </p>
          <h1 className="text-[clamp(1.75rem,3vw,2.5rem)] font-normal leading-[1.1] tracking-[-0.03em] text-ink">
            {p.title}
          </h1>
          <ConditionBadge condition={p.condition} grade={graded ? p.variant : null} guide />

          <section aria-label="Prețul de acum" className="mt-2">
            {p.priceBani != null ? (
              <>
                <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                  <p className="text-5xl font-medium tracking-[-0.04em] text-ink tabular-nums">
                    {formatMoney(p.priceBani, p.currency)}
                  </p>
                  {p.listPriceBani != null && p.listPriceBani > p.priceBani && (
                    <span className="pb-1.5 text-lg">
                      <StrikePrice
                        bani={p.listPriceBani}
                        currency={p.currency}
                        reveal={revealVerdict}
                        delay={0.08}
                      />
                    </span>
                  )}
                  {p.previousPriceBani != null && (
                    <span className="pb-2">
                      <DropChip from={p.previousPriceBani} to={p.priceBani} />
                    </span>
                  )}
                </div>
                {ref && (
                  <PriceDelta
                    from={ref.bani}
                    to={p.priceBani}
                    label={ref.long}
                    className="mt-2"
                  />
                )}
              </>
            ) : pending ? (
              <div>
                <div className="h-12 w-48 animate-pulse rounded bg-surface-2" aria-hidden="true" />
                <p className="mt-2 text-meta text-ink-2">Citim prețul de pe {STORE_NAME[p.store]}, durează câteva secunde.</p>
              </div>
            ) : gone ? (
              <div>
                <p className="text-2xl font-semibold text-ink">Nu se mai vinde</p>
                <p className="mt-1 text-body text-ink-2">
                  Magazinul a scos produsul de pe site.
                  {lastPrice != null && <> Ultimul preț: <span className="tabular-nums">{formatMoney(lastPrice, p.currency)}</span>.</>}{" "}
                  Istoricul rămâne mai jos.
                </p>
              </div>
            ) : (
              <div>
                {/* „Fără stoc” doar când magazinul spune asta; altfel pagina lui pur și simplu nu are preț. */}
                <p className="text-2xl font-semibold text-ink">{p.inStock === false ? "Fără stoc" : "Magazinul nu afișează prețul"}</p>
                {p.inStock !== false && p.lastPriceBani == null && (
                  <p className="mt-1 text-body text-ink-2">Pagina produsului nu are preț acum. Îl citim din nou și îl arătăm când apare.</p>
                )}
                {p.lastPriceBani != null && (
                  <p className="mt-1 text-body text-ink-2">
                    Ultimul preț: <span className="font-medium text-ink tabular-nums">{formatMoney(p.lastPriceBani, p.currency)}</span>
                  </p>
                )}
              </div>
            )}
            {!gone && !pending && (
              <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-meta text-ink-2">
                {p.inStock === null && (
                  <div className="flex gap-1">
                    <dt>Stoc:</dt>
                    <dd className="font-medium text-ink/80">{NO_DATA}</dd>
                  </div>
                )}
                {!STORE_DATA[p.store].listPrice && (
                  <div className="flex gap-1">
                    <dt>Preț tăiat:</dt>
                    <dd className="font-medium text-ink/80">{NO_DATA}</dd>
                  </div>
                )}
                {blocked && p.priceBani != null && (
                  <div>Prețul e cel de la ultima citire reușită.</div>
                )}
              </dl>
            )}
            {cheaper && cheaper.priceBani != null && (
              <a
                href="#magazine"
                className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-lg text-body text-ink-2 transition-colors duration-150 hover:text-ink"
              >
                {gone ? "Încă se vinde la" : p.priceBani == null ? "În stoc la" : "Mai ieftin la"}{" "}
                <span className="font-medium text-down tabular-nums">
                  {STORE_NAME[cheaper.store]}: {formatMoney(cheaper.priceBani, cheaper.currency)}
                </span>
                <span className="underline decoration-line-strong underline-offset-4">vezi magazinele</span>
              </a>
            )}
            {p.verdict && (
              <div className="mt-5">
                <VerdictCard
                  verdict={p.verdict}
                  currency={p.currency}
                  reveal={revealVerdict}
                />
                <Link
                  to={`/magazine/${p.store}`}
                  className="mt-3 inline-block text-meta text-ink-2 underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:text-ink"
                >
                  Cât de reale sunt reducerile la {STORE_NAME[p.store]}
                </Link>
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center gap-2">
            {!tracked && !gone && (
              <Button
                variant="primary"
                aria-expanded={sized ? sizing : undefined}
                disabled={add.isPending || (ungraded && !sized)}
                onClick={() => (sized ? setSizing((v) => !v) : track(p.url))}
              >
                {sized
                  ? sizing
                    ? "Închide"
                    : graded
                      ? "Alege starea și urmărește"
                      : "Alege mărimea și urmărește"
                  : ungraded
                    ? pending
                      ? "Citim stările…"
                      : "Stările apar după prima citire"
                    : "Urmărește"}
              </Button>
            )}
            {!guest && tracked && !blocked && !gone && (
              <RefreshButton
                busy={pending}
                onRefresh={() => refresh.mutate()}
              />
            )}
            {!guest && blocked && p.retryAt && (
              <span className="inline-flex h-11 items-center px-2 text-sm text-ink-2">
                Reîncercăm automat la {formatClock(p.retryAt)}
              </span>
            )}
            <a
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
            >
              Deschide pe {STORE_NAME[p.store]}
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
            {!guest && tracked && (
              <DeleteButton
                title={p.title}
                onConfirm={() => {
                  del.mutate(p.id);
                  toast("Nu mai urmărim produsul.");
                  navigate("/");
                }}
              />
            )}
          </div>
          {sizing && !tracked && p.variants && (
            <div role="group" aria-label={graded ? "Starea pe care o urmărești" : "Mărimea pe care o urmărești"} className="flex flex-wrap gap-2">
              {graded && <p className="w-full text-meta text-ink-2">Alege starea pe care o urmărești. Fiecare are prețul și istoricul ei.</p>}
              {p.variants.map((v) => (
                <button
                  key={v.url + v.label}
                  type="button"
                  disabled={add.isPending}
                  onClick={() => track(v.url, v.label)}
                  className={cn(
                    "inline-flex h-11 min-w-11 items-center gap-1.5 rounded-lg border border-line px-3 text-body transition-colors duration-150 hover:border-line-strong hover:bg-surface-2",
                    v.inStock === false ? "text-ink-2" : "text-ink",
                  )}
                >
                  <span className={cn(v.inStock === false && "line-through decoration-ink-2/60")}>{v.label}</span>
                  {v.priceBani != null && (
                    <span className="text-meta text-ink-2 tabular-nums">{formatMoney(v.priceBani, p.currency)}</span>
                  )}
                  {v.inStock === false && <span className="text-meta text-ink-2">fără stoc</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <StoreOffers
            offers={p.offers}
            variant={p.variant}
            following={following}
            trackingAll={trackOffers.isPending}
            onTrackAll={guest ? undefined : trackAll}
          />

          <section
            aria-labelledby="chart-heading"
            className="rounded-lg border border-line bg-surface p-5 sm:p-6"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2
                id="chart-heading"
                className="text-lg font-medium tracking-[-0.02em] text-ink"
              >
                Istoricul prețului
              </h2>
              <div className="flex items-center gap-1">
                <RangeToggle value={range} onChange={setRange} />
                <IconButton
                  label={table ? "Arată graficul" : "Arată ca tabel"}
                  onClick={() => setTable((t) => !t)}
                  aria-pressed={table}
                >
                  {table ? (
                    <ChartLine size={18} aria-hidden="true" />
                  ) : (
                    <Table2 size={18} aria-hidden="true" />
                  )}
                </IconButton>
              </div>
            </div>
            {p.history.length < 2 || lastPrice == null ? (
              <p className="py-12 text-center text-sm text-ink-2">
                {p.history.length === 0
                  ? "Nu există date: n-am citit încă niciun preț pentru produsul ăsta."
                  : lastPrice == null
                    ? "De când îl verificăm, produsul n-a fost în stoc. Graficul pornește când revine."
                    : "Avem un singur preț până acum. Graficul apare după a doua verificare."}
              </p>
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={table ? "table" : "chart"}
                  variants={crossfade}
                  initial="hidden"
                  animate="shown"
                  exit="exit"
                >
                  {table ? (
                    <ChartTable
                      history={p.history}
                      currency={p.currency}
                      range={range}
                    />
                  ) : (
                    <PriceChart
                      history={p.history}
                      currency={p.currency}
                      range={range}
                      verdict={p.verdict}
                      drawIn={firstChart}
                      dotColor={dotColor}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            )}
            <p className="mt-3 text-meta text-ink-2">
              Prețuri în {p.currency === "EUR" ? "euro" : "lei"}, câte unul pe
              zi. Zona gri:{" "}
              {p.verdict
                ? "cele 30 de zile dinaintea reducerii"
                : "ultimele 30 de zile"}
              . Trage graficul ca să vezi zilele mai vechi.
            </p>
          </section>
        </div>

        <aside className="flex flex-col gap-6">
          {!guest && !tracked ? (
            <section
              aria-labelledby="alert-heading"
              className="rounded-lg border border-line bg-surface p-5"
            >
              <h2 id="alert-heading" className="text-lg font-medium tracking-[-0.02em] text-ink">
                Alertă de preț
              </h2>
              <p className="mt-2 text-body text-ink-2">
                Încă nu urmărești produsul. Urmărește-l ca să-i salvăm prețul în fiecare zi și să pui o alertă când
                scade.
              </p>
            </section>
          ) : guest ? (
            <section
              aria-labelledby="alert-heading"
              className="rounded-lg border border-link/25 bg-[linear-gradient(160deg,rgb(47_91_245/0.14),transparent_60%)] bg-surface p-5"
            >
              <h2
                id="alert-heading"
                className="text-lg font-medium tracking-[-0.02em] text-ink"
              >
                Alertă de preț
              </h2>
              <p className="mt-2 text-body text-ink-2">
                Cu un cont gratuit afli pe Telegram sau pe email când scade
                prețul, și urmărești orice produs din cele 10 magazine pe care le verificăm.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to={`/cont-nou?next=${encodeURIComponent(`/p/${p.id}`)}`}
                  className="inline-flex h-11 items-center rounded-lg bg-accent px-4 text-body font-medium text-on-accent transition-[background-color,translate,scale] duration-150 hover:-translate-y-px active:scale-[0.97]"
                >
                  Creează cont
                </Link>
                <Link
                  to={`/conectare?next=${encodeURIComponent(`/p/${p.id}`)}`}
                  className="inline-flex h-11 items-center rounded-lg px-3 text-body font-medium text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink"
                >
                  Am deja cont
                </Link>
              </div>
            </section>
          ) : (
            <section
              aria-labelledby="alert-heading"
              className="rounded-lg border border-line bg-surface p-5"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2
                  id="alert-heading"
                  className="text-lg font-medium tracking-[-0.02em] text-ink"
                >
                  Alertă de preț
                </h2>
                <BellButton
                  active={p.watching}
                  ringKey={ring}
                  label="Alertă de preț"
                  tabIndex={-1}
                  aria-hidden="true"
                />
              </div>
              <AlertForm
                product={p}
                existing={existing}
                onSubmit={saveAlert}
                busy={upsert.isPending}
              />
            </section>
          )}

          <section className="rounded-lg bg-surface-2 p-5 text-base text-ink/80">
            <h2 className="mb-3 text-lg font-medium tracking-[-0.02em] text-ink">
              Cum verificăm reducerea
            </h2>
            <ul className="flex flex-col gap-2">
              <li>
                Comparăm prețul cu cel mai mic din cele 30 de zile dinaintea
                reducerii, cum cere legea.
              </li>
              <li>
                Îl comparăm și cu prețul normal de acum 1–3 luni, ca să prindem
                prețurile umflate înainte.
              </li>
              <li>
                Verificăm dacă prețul tăiat a fost vreodată prețul real de
                vânzare.
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

/** Ștergerea cere confirmare. Dialogul vine din direcția butonului apăsat (origin awareness). */
function DeleteButton({
  title,
  onConfirm,
}: {
  title: string;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  const origin = useRef({ x: 0, y: 0 });
  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <AlertDialog.Trigger asChild>
        <IconButton
          label="Nu mai urmări produsul"
          onPointerDown={(e) => {
            origin.current = {
              x: (e.clientX - window.innerWidth / 2) * 0.2,
              y: (e.clientY - window.innerHeight / 2) * 0.2,
            };
          }}
        >
          <Trash size={18} aria-hidden="true" />
        </IconButton>
      </AlertDialog.Trigger>
      <AnimatePresence>
        {open && (
          <AlertDialog.Portal forceMount>
            <AlertDialog.Overlay forceMount asChild>
              <motion.div
                className="fixed inset-0 z-40 bg-black/40"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: dur.base }}
              />
            </AlertDialog.Overlay>
            <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-4">
              <AlertDialog.Content forceMount asChild>
                <motion.div
                  initial={{ opacity: 0, scale: 0.92, ...origin.current }}
                  animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                  exit={{
                    opacity: 0,
                    scale: 0.96,
                    transition: { duration: dur.fast, ease: ease.in },
                  }}
                  transition={{ duration: dur.enter, ease: ease.out }}
                  className="pointer-events-auto w-full max-w-sm rounded-lg border border-line bg-surface p-5 shadow-pop"
                >
                  <AlertDialog.Title className="text-base font-semibold text-ink">
                    Nu mai urmărești produsul?
                  </AlertDialog.Title>
                  <AlertDialog.Description className="mt-1.5 text-sm text-ink-2">
                    Ștergem „{title}” din listă, împreună cu istoricul și alerta
                    lui. Nu se poate anula.
                  </AlertDialog.Description>
                  <div className="mt-5 flex justify-end gap-2">
                    <AlertDialog.Cancel asChild>
                      <Button variant="secondary">Păstrează</Button>
                    </AlertDialog.Cancel>
                    <AlertDialog.Action asChild>
                      <Button onClick={onConfirm}>Șterge produsul</Button>
                    </AlertDialog.Action>
                  </div>
                </motion.div>
              </AlertDialog.Content>
            </div>
          </AlertDialog.Portal>
        )}
      </AnimatePresence>
    </AlertDialog.Root>
  );
}
