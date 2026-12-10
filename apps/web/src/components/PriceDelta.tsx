import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { formatPct, pctChange } from "@/lib/format";
import { dur, ease, spring } from "@/motion/tokens";

/** Direcția prețului: verde când scade (bine pentru cumpărător), roșu când crește. Mereu cu săgeată. */
export function PriceDelta({ from, to, label, className }: { from: number; to: number; label?: string; className?: string }) {
  const change = pctChange(from, to);
  const rounded = Math.round(change * 100);
  if (rounded === 0) {
    return <span className={cn("text-sm text-ink-2", className)}>{label ? `${label}: ` : ""}neschimbat</span>;
  }
  const down = change < 0;
  const Icon = down ? ArrowDownRight : ArrowUpRight;
  return (
    <span className={cn("inline-flex items-center gap-1 text-sm tabular-nums", down ? "text-down" : "text-up", className)}>
      <Icon size={14} strokeWidth={2.25} aria-hidden="true" />
      <span>
        {formatPct(change, { signed: true })}
        {label && <span className="text-ink-2"> {label}</span>}
      </span>
    </span>
  );
}

/**
 * Acțiune secundară: când prețul a scăzut de la ultima verificare, un chip mic urcă lângă preț.
 * Follow-through: se așază cu un mic bounce, după ce prețul e deja la locul lui.
 */
export function DropChip({ from, to }: { from: number; to: number }) {
  const change = pctChange(from, to);
  if (change > -0.005) return null;
  return (
    <motion.span
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ y: { ...spring.bouncy, delay: 0.12 }, opacity: { duration: dur.fast, ease: ease.out, delay: 0.12 } }}
      className="inline-flex h-6 items-center gap-1 rounded-full border border-line bg-surface px-2 text-xs font-medium text-down tabular-nums"
    >
      <ArrowDownRight size={12} strokeWidth={2.5} aria-hidden="true" />
      {formatPct(change, { signed: true })}
      <span className="sr-only">față de verificarea anterioară</span>
    </motion.span>
  );
}
