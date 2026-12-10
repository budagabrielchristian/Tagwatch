import type { Currency, Verdict } from "@tagwatch/shared";
import { motion } from "motion/react";
import { formatMoney, formatPct } from "@/lib/format";
import { explainVerdict } from "@/lib/verdict-copy";
import { dur, ease, stagger } from "@/motion/tokens";
import { VerdictBadge } from "./VerdictBadge";

/**
 * Peak-end: momentul de vârf al aplicației. La prima vizită, badge-ul apare exagerat, linia de tăiere
 * se desenează (în StrikePrice), apoi explicația și cifrele vin pe rând. Fiecare pas durează sub 300ms.
 */
export function VerdictCard({ verdict, currency, reveal }: { verdict: Verdict; currency: Currency; reveal: boolean }) {
  const step = (i: number) =>
    reveal
      ? {
          initial: { opacity: 0, y: 4 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: dur.base, ease: ease.out, delay: 0.16 + i * stagger.step * 3 },
        }
      : {};

  const stats: Array<{ label: string; value: string }> = [
    { label: "Anunțat", value: formatPct(-verdict.advertisedPct, { signed: true }) },
  ];
  if (verdict.realPct != null) stats.push({ label: "Real", value: formatPct(-verdict.realPct, { signed: true }) });
  if (verdict.min30Bani != null) stats.push({ label: "Minim 30 zile", value: formatMoney(verdict.min30Bani, currency) });
  if (verdict.normalBani != null) stats.push({ label: "Preț normal", value: formatMoney(verdict.normalBani, currency) });

  return (
    <div className="rounded-xl border border-line bg-bg p-4">
      <VerdictBadge code={verdict.code} reveal={reveal} size="md" />
      <motion.p {...step(0)} className="mt-3 text-sm leading-relaxed text-ink">
        {explainVerdict(verdict, currency)}
      </motion.p>
      <motion.dl {...step(1)} className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-xs text-ink-2">{s.label}</dt>
            <dd className="text-sm font-semibold text-ink tabular-nums">{s.value}</dd>
          </div>
        ))}
      </motion.dl>
    </div>
  );
}
