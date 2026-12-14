import type { ProductSummary, TelegramChannel, Watch } from "@tagwatch/shared";
import { Mail, Send, Trash } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import {
  useDeleteWatch,
  useProducts,
  useSetWatchActive,
  useTelegram,
  useTelegramAction,
  useWatches,
} from "@/api/queries";
import { useMe } from "@/api/auth";
import { Button, ButtonLink, IconButton } from "@/components/Button";
import { ProductPhoto } from "@/components/ProductPhoto";
import { STORE_NAME } from "@/components/StoreChip";
import { Switch } from "@/components/Switch";
import { formatMoney, formatPct } from "@/lib/format";
import { useFirstTime } from "@/lib/seen";
import { channelsText } from "@/components/alerts/ChannelPicker";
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

function channelLabel(w: Watch, telegram: TelegramChannel | undefined): string {
  const last = w.lastSentAt ? ` · ultima: ${new Date(w.lastSentAt).toLocaleDateString("ro-RO", { day: "numeric", month: "short" })}` : "";
  const base = `Pe ${channelsText(w.channels)}`;
  if (!w.channels.includes("telegram") || telegram?.linked) return `${base}${last}`;
  const why = telegram && !telegram.available ? "botul nu e pornit" : "Telegram nelegat";
  return w.channels.includes("email") ? `${base} · ${why}, vine doar emailul${last}` : `${base} · ${why}, vine pe email${last}`;
}

export function Alerts() {
  const { data: watches, isLoading } = useWatches();
  const navigate = useNavigate();
  const { data: products } = useProducts();
  const setActive = useSetWatchActive();
  const remove = useDeleteWatch();
  const animateIn = useFirstTime("alerts-list", { persist: false });
  const { data: telegram } = useTelegram();

  return (
    <div className="flex max-w-3xl flex-col gap-10">
      <div>
        <h1 className="text-[clamp(2rem,4.4vw,3rem)] font-normal leading-[1.05] tracking-[-0.035em] text-ink">
          Alerte de preț
        </h1>
        <p className="mt-3 text-base text-ink/80">
          Te anunțăm pe email, pe Telegram sau pe amândouă: alegi la fiecare alertă.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <EmailCard />
        <TelegramCard />
      </div>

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
          <div className="h-16 animate-pulse rounded-lg bg-surface-2" />
        )}

        {watches && watches.length === 0 && products && (
          <div className="flex flex-col items-center gap-4 rounded-lg bg-surface-2 px-4 py-12 text-center">
            {products.length === 0 ? (
              <>
                <p className="text-base text-ink">Nu urmărești niciun produs încă.</p>
                <p className="max-w-md text-body text-ink-2">
                  Alertele sunt pe produsele urmărite. Caută un produs sau lipește linkul lui, apoi apasă pe clopoțel.
                </p>
                <ButtonLink href="/" onClick={(e) => { e.preventDefault(); navigate("/"); }} className="w-fit">
                  Caută un produs
                </ButtonLink>
              </>
            ) : (
              <>
                <p className="text-base text-ink">Nicio alertă încă.</p>
                <p className="max-w-md text-body text-ink-2">
                  Urmărești {products.length === 1 ? "un produs" : `${products.length} produse`}. Apasă pe clopoțelul de
                  lângă unul ca să pornești o alertă.
                </p>
                <ButtonLink href="/produse" onClick={(e) => { e.preventDefault(); navigate("/produse"); }} variant="secondary" className="w-fit">
                  Vezi produsele mele
                </ButtonLink>
              </>
            )}
          </div>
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
                    className="group relative flex items-center gap-4 rounded-lg border border-line bg-surface p-2 pr-3 transition-[transform,border-color] duration-[120ms] ease-out hover:-translate-y-0.5 hover:border-line-strong hover:duration-[180ms]"
                  >
                    <span className="h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                      <ProductPhoto
                        src={p?.imageUrl}
                        fallback={null}
                        className="transition-transform duration-[400ms] ease-out group-hover:scale-[1.03] group-hover:duration-[600ms]"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/p/${w.productId}`}
                        className="block truncate text-base font-medium text-ink decoration-1 underline-offset-[5px] outline-none group-hover:underline focus-visible:underline after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-link"
                      >
                        {p?.title ?? "Produs"}
                      </Link>
                      <p className="text-meta font-medium text-ink-2">
                        {p && <>{STORE_NAME[p.store]} · </>}
                        {p?.variant && <>{p.variant} · </>}
                        <span className={w.active ? undefined : "line-through"}>
                          {describe(w, p)}
                        </span>
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-meta text-ink-2">
                        {w.channels.includes("email") ? <Mail size={14} aria-hidden="true" /> : <Send size={14} aria-hidden="true" />}
                        {channelLabel(w, telegram)}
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

function EmailCard() {
  const { data: me } = useMe();
  return (
    <section aria-labelledby="email-heading" className="rounded-lg border border-line bg-surface p-5">
      <div className="flex items-start gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-link" aria-hidden="true">
          <Mail size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <h2 id="email-heading" className="text-lg font-medium tracking-[-0.02em] text-ink">
              Email
            </h2>
            {/* Ținta rămâne de 44px, dar nu împinge rândul: marginile negative o țin în înălțimea titlului. */}
            <Link
              to="/profil?sectiune=cont"
              className="-my-3 inline-flex h-11 shrink-0 items-center text-body text-link underline-offset-4 hover:underline"
            >
              Schimbă adresa
            </Link>
          </div>
          <p className="mt-1 text-base text-ink/80">
            Alertele pe email vin la <span className="break-all text-ink">{me?.email ?? "adresa contului"}</span>.
          </p>
        </div>
      </div>
    </section>
  );
}

function TelegramCard() {
  const { data } = useTelegram();
  const action = useTelegramAction();

  return (
    <section
      aria-labelledby="tg-heading"
      className="rounded-lg border border-line bg-surface p-5"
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
                  Botul de Telegram nu e pornit încă pe server. Până atunci, alertele pe Telegram vin pe email.
                </p>
              ) : data?.linked ? (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-base text-ink/80">
                    Legat. Alertele pentru care alegi Telegram vin ca mesaje de la bot.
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
                    Deschide botul și apasă Start: îi trimite singur codul. Sau scrie-i mesajul de mai jos.
                  </p>
                  <code className="w-fit rounded-md border border-line bg-surface-2 px-3 py-2 font-mono text-base tracking-wider text-ink">
                    /start {data.code}
                  </code>
                  <div className="flex flex-wrap gap-2">
                    {data.botUsername && (
                      <ButtonLink href={`https://t.me/${data.botUsername}?start=${data.code}`} target="_blank" rel="noreferrer" className="w-fit">
                        Deschide @{data.botUsername}
                      </ButtonLink>
                    )}
                    <Button
                      variant="secondary"
                      className="w-fit"
                      onClick={() =>
                        action.mutate("confirm", {
                          onSuccess: (s) => {
                            if (!s.linked) toast("Încă n-am primit codul. Trimite-l botului și încearcă din nou.");
                          },
                        })
                      }
                      disabled={action.isPending}
                    >
                      {action.isPending ? "Verificăm…" : "Am trimis codul"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-base text-ink/80">
                    Leagă-l ca să poți primi alertele ca mesaje, pe telefon.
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
