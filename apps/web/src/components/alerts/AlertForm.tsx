import type { AlertChannel, Currency, ProductSummary, Watch, WatchRule } from "@tagwatch/shared";
import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { RadioGroup } from "radix-ui";
import { useId, useState } from "react";
import { useSettings } from "@/api/auth";
import { useTelegram } from "@/api/queries";
import { Button } from "@/components/Button";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import { dur, ease } from "@/motion/tokens";
import { ChannelPicker, telegramNote } from "./ChannelPicker";

type Kind = WatchRule["kind"];

/** Hick: trei preseturi clare, restul ascuns sub „Mai multe”. */
const PRESETS: Array<{ kind: Kind; title: string; hint: string }> = [
  { kind: "any_drop", title: "Orice scădere", hint: "Te anunțăm când prețul scade, oricât de puțin." },
  { kind: "below", title: "Sub un preț", hint: "Alegi tu pragul." },
  { kind: "restock", title: "Revine în stoc", hint: "Pentru produsele epuizate." },
];

interface AlertFormProps {
  product: Pick<ProductSummary, "id" | "priceBani" | "currency" | "inStock">;
  existing?: Watch;
  onSubmit: (rule: WatchRule, minDropPct: number | null, channels: AlertChannel[]) => void;
  busy?: boolean;
  /** În popover: fără descrieri sub opțiuni, ca să încapă sub clopoțel. */
  compact?: boolean;
}

function parseMoney(input: string): number | null {
  const cleaned = input.replace(/[^\d,.]/g, "").replace(/\./g, "").replace(",", ".");
  const value = Number.parseFloat(cleaned);
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) : null;
}

function defaultTarget(priceBani: number | null): string {
  if (priceBani == null) return "";
  return String(Math.floor((priceBani * 0.9) / 100));
}

export function AlertForm({ product, existing, onSubmit, busy, compact = false }: AlertFormProps) {
  const id = useId();
  // Fără date despre stoc (JYSK), „Revine în stoc” n-ar putea suna niciodată.
  const stockKnown = product.inStock !== null;
  const [kind, setKind] = useState<Kind>(existing?.rule.kind ?? (product.inStock === false ? "restock" : "any_drop"));
  const [target, setTarget] = useState(
    existing?.rule.kind === "below" ? String(existing.rule.targetBani / 100) : defaultTarget(product.priceBani),
  );
  // O alertă nouă pornește de la pragul ales în profil (Preferințe).
  const settings = useSettings().data;
  const preferred = settings?.preferences.defaultMinDropPct ?? null;
  const startDrop = existing ? existing.minDropPct : preferred;
  const [more, setMore] = useState(startDrop != null);
  const [minDrop, setMinDrop] = useState(startDrop != null ? String(Math.round(startDrop * 100)) : "5");
  // Canalele: ale alertei, altfel cele alese dinainte în profil.
  const [channels, setChannels] = useState<AlertChannel[]>(existing?.channels ?? settings?.notifications.channels ?? ["email"]);
  const { data: telegram } = useTelegram();
  const note = telegramNote(channels, telegram);
  const targetBani = parseMoney(target);
  const targetError = kind === "below" && targetBani == null ? "Scrie un preț, de exemplu 1.999." : null;

  const submit = () => {
    if (targetError) return;
    const rule: WatchRule =
      kind === "below" ? { kind, targetBani: targetBani! } : { kind };
    const pct = more && kind === "any_drop" ? Math.min(Math.max(Number(minDrop) || 0, 1), 90) / 100 : null;
    onSubmit(rule, pct, channels);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-3"
    >
      <RadioGroup.Root
        value={kind}
        onValueChange={(v) => setKind(v as Kind)}
        aria-label="Când te anunțăm"
        className="flex flex-col gap-1.5"
      >
        {PRESETS.map((p) => (
          <RadioGroup.Item
            key={p.kind}
            value={p.kind}
            disabled={p.kind === "restock" && !stockKnown}
            className={cn(
              "flex w-full gap-3 rounded-lg border px-3 text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50",
              compact ? "min-h-11 items-center py-2" : "min-h-14 items-start py-2.5",
              kind === p.kind ? "border-ink bg-surface" : "border-line bg-surface hover:bg-surface-2",
            )}
          >
            <span
              className={cn(
                "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                !compact && "mt-0.5",
                kind === p.kind ? "border-ink" : "border-line-strong",
              )}
              aria-hidden="true"
            >
              <RadioGroup.Indicator asChild>
                <motion.span
                  className="block h-2 w-2 rounded-full bg-ink"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: dur.fast, ease: ease.out }}
                />
              </RadioGroup.Indicator>
            </span>
            <span className="flex flex-col">
              <span className="text-sm font-medium text-ink">{p.title}</span>
              {!compact && (
                <span className="text-xs text-ink-2">
                  {p.kind === "restock" && !stockKnown ? "Nu există date despre stoc la magazinul ăsta." : p.hint}
                </span>
              )}
            </span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>

      <AnimatePresence initial={false}>
        {kind === "below" && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: dur.base, ease: ease.inOut }}
            className="overflow-hidden"
          >
            <label htmlFor={`${id}-target`} className="mb-1 block text-xs font-medium text-ink-2">
              Prețul țintă ({product.currency === "EUR" ? "€" : "lei"})
            </label>
            <input
              id={`${id}-target`}
              inputMode="decimal"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              aria-invalid={!!targetError}
              aria-describedby={targetError ? `${id}-err` : undefined}
              className="h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-base tabular-nums text-ink outline-none focus:border-link focus:ring-3 focus:ring-accent/15"
            />
            {targetError ? (
              <p id={`${id}-err`} className="mt-1 text-xs text-up">
                {targetError}
              </p>
            ) : (
              product.priceBani != null && (
                <p className="mt-1 text-xs text-ink-2">
                  Acum: {formatMoney(product.priceBani, product.currency as Currency)}
                </p>
              )
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {kind === "any_drop" && (
        <div>
          <button
            type="button"
            onClick={() => setMore((m) => !m)}
            aria-expanded={more}
            className="inline-flex h-9 items-center gap-1 text-xs font-medium text-ink-2 hover:text-ink"
          >
            Mai multe
            <motion.span animate={{ rotate: more ? 180 : 0 }} transition={{ duration: dur.fast, ease: ease.out }} className="inline-flex">
              <ChevronDown size={14} aria-hidden="true" />
            </motion.span>
          </button>
          <AnimatePresence initial={false}>
            {more && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: dur.base, ease: ease.inOut }}
                className="overflow-hidden"
              >
                <label htmlFor={`${id}-min`} className="flex items-center gap-2 pt-1 text-sm text-ink">
                  Doar scăderi de cel puțin
                  <input
                    id={`${id}-min`}
                    inputMode="numeric"
                    value={minDrop}
                    onChange={(e) => setMinDrop(e.target.value.replace(/\D/g, "").slice(0, 2))}
                    className="h-9 w-14 rounded-md border border-line-strong bg-surface px-2 text-center text-sm tabular-nums outline-none focus:border-link focus:ring-3 focus:ring-accent/15"
                  />
                  %
                </label>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <span id={`${id}-channel`} className="text-xs font-medium text-ink-2">
          Unde primești alerta (unul sau amândouă)
        </span>
        <ChannelPicker value={channels} onChange={setChannels} labelledBy={`${id}-channel`} size="sm" />
        {note && <p className="text-xs text-ink-2">{note}</p>}
      </div>

      <Button type="submit" disabled={busy} className="w-full">
        {existing ? "Actualizează alerta" : "Pornește alerta"}
      </Button>
    </form>
  );
}
