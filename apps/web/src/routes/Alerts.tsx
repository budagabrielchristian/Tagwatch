import type { ProductSummary, Watch } from "@tagwatch/shared";
import { Trash } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Link } from "react-router";
import { toast } from "sonner";
import {
  useDeleteWatch,
  useProducts,
  useSetWatchActive,
  useTelegram,
  useTelegramAction,
  useWatches,
} from "@/api/queries";
import { Button, IconButton } from "@/components/Button";
import { STORE_NAME } from "@/components/StoreChip";
import { Switch } from "@/components/Switch";
import { formatMoney, formatPct } from "@/lib/format";
import { useFirstTime } from "@/lib/seen";
import { listItem } from "@/motion/presets";
import { dur, ease } from "@/motion/tokens";

function describe(w: Watch, p: ProductSummary | undefined): string {
  switch (w.rule.kind) {
    case "any_drop":
      return w.minDropPct
        ? `Scăderi de cel puțin ${formatPct(w.minDropPct)}`
        : "Orice scădere de preț";
    case "below":
      return `Sub ${formatMoney(w.rule.targetBani, p?.currency ?? "RON")}`;
    case "restock":
      return "Când revine în stoc";
  }
}

export function Alerts() {
  const { data: watches, isLoading } = useWatches();
  const { data: products } = useProducts();
  const setActive = useSetWatchActive();
  const remove = useDeleteWatch();
  const animateIn = useFirstTime("alerts-list", { persist: false });

  return (
    <div className="flex max-w-3xl flex-col gap-10">
      <div>
        <h1 className="text-[clamp(2rem,4.4vw,3rem)] font-normal leading-[1.05] tracking-[-0.035em] text-ink">
          Alerte de preț
        </h1>
        <p className="mt-3 text-base text-ink/80">Unde și când te anunțăm.</p>
      </div>

      <TelegramCard />

      <section
        aria-labelledby="watches-heading"
        className="flex flex-col gap-3"
      >
        <h2
          id="watches-heading"
          className="text-xl font-medium tracking-[-0.02em] text-ink"
        >
          Alertele tale
          <span className="sr-only">: </span>
          {watches && (
            <span className="ml-1.5 font-normal text-ink-2 tabular-nums">
              {watches.length}
            </span>
          )}
        </h2>

        {isLoading && (
          <div className="h-16 animate-pulse rounded-[20px] bg-surface-2" />
        )}

        {watches && watches.length === 0 && (
          <p className="rounded-[20px] bg-surface-2 px-4 py-12 text-center text-base text-ink/80">
            Nicio alertă încă. Apasă pe clopoțelul de lângă un produs ca să
            pornești una.
          </p>
        )}

        {watches && watches.length > 0 && (
          <ul className="flex flex-col gap-2">
            <AnimatePresence initial={false}>
              {watches.map((w, i) => {
                const p = products?.find((x) => x.id === w.productId);
                return (
                  <motion.li
                    key={w.id}
                    layout="position"
                    variants={listItem}
                    custom={i}
                    initial={animateIn ? "hidden" : false}
                    animate="shown"
                    exit="exit"
                    className="group relative flex items-center gap-4 rounded-[20px] border border-line bg-surface p-2 pr-3 transition-[transform,border-color] duration-[120ms] ease-out hover:-translate-y-0.5 hover:border-line-strong hover:duration-[180ms]"
                  >
                    <span className="h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                      {p?.imageUrl && (
                        <img
                          src={p.imageUrl}
                          alt=""
                          loading="lazy"
                          data-source="stand-in"
                          className="h-full w-full object-cover transition-transform duration-[400ms] ease-out group-hover:scale-[1.03] group-hover:duration-[600ms]"
                        />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/p/${w.productId}`}
                        className="block truncate text-base font-medium text-ink decoration-1 underline-offset-[5px] outline-none group-hover:underline focus-visible:underline after:absolute after:inset-0 after:rounded-[20px] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-link"
                      >
                        {p?.title ?? "Produs"}
                      </Link>
                      <p className="text-[13px] font-medium text-ink-2">
                        {p && <>{STORE_NAME[p.store]} · </>}
                        {p?.variant && <>{p.variant} · </>}
                        <span className={w.active ? undefined : "line-through"}>
                          {describe(w, p)}
                        </span>
                      </p>
                    </div>
                    <span className="relative z-10 flex items-center gap-1">
                      <Switch
                        checked={w.active}
                        onCheckedChange={(active) =>
                          setActive.mutate({ id: w.id, active })
                        }
                        label={`Alertă pentru ${p?.title ?? "produs"}`}
                      />
                      <IconButton
                        label="Șterge alerta"
                        onClick={() => {
                          remove.mutate(w.id);
                          toast("Am șters alerta.");
                        }}
                      >
                        <Trash size={16} aria-hidden="true" />
                      </IconButton>
                    </span>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </section>
    </div>
  );
}

function TelegramCard() {
  const { data } = useTelegram();
  const action = useTelegramAction();

  return (
    <section
      aria-labelledby="tg-heading"
      className="rounded-[20px] border border-line bg-surface p-5"
    >
      <div className="flex items-start gap-4">
        <img
          src="/icons/telegram.svg"
          alt=""
          width={40}
          height={40}
          className="h-10 w-10 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <h2
            id="tg-heading"
            className="text-lg font-medium tracking-[-0.02em] text-ink"
          >
            Telegram
          </h2>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={data?.linked ? "linked" : data?.code ? "code" : "idle"}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: dur.base, ease: ease.out }}
            >
              {data && !data.available ? (
                <p className="mt-1 text-base text-ink/80">
                  Alertele pe Telegram vin în curând. Până atunci, alertele tale se salvează și pornesc singure când e
                  gata.
                </p>
              ) : data?.linked ? (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-base text-ink/80">
                    Conectat. Alertele vin ca mesaje de la bot.
                  </p>
                  <Button
                    variant="ghost"
                    onClick={() => action.mutate("unlink")}
                  >
                    Deconectează
                  </Button>
                </div>
              ) : data?.code ? (
                <div className="mt-1 flex flex-col gap-3">
                  <p className="text-base text-ink/80">
                    Trimite codul de mai jos botului Tagwatch pe Telegram.
                  </p>
                  <code className="w-fit rounded-md border border-line bg-surface-2 px-3 py-2 font-mono text-base tracking-wider text-ink">
                    /start {data.code}
                  </code>
                  <Button
                    className="w-fit"
                    onClick={() => action.mutate("confirm")}
                    disabled={action.isPending}
                  >
                    {action.isPending ? "Verificăm…" : "Am trimis codul"}
                  </Button>
                </div>
              ) : (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-base text-ink/80">
                    Primești alertele ca mesaje, pe telefon.
                  </p>
                  <Button
                    onClick={() => action.mutate("link")}
                    disabled={action.isPending}
                  >
                    Leagă Telegram
                  </Button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
