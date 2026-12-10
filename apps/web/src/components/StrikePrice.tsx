import type { Currency } from "@tagwatch/shared";
import { motion } from "motion/react";
import { formatMoney } from "@/lib/format";
import { dur, ease } from "@/motion/tokens";

interface StrikePriceProps {
  bani: number;
  currency: Currency;
  /** Peak-end: prima oară, linia de tăiere se desenează peste prețul „vechi” anunțat. */
  reveal?: boolean;
  delay?: number;
}

/** Prețul tăiat afișat de magazin. Linia e un element separat, ca s-o putem desena. */
export function StrikePrice({ bani, currency, reveal = false, delay = 0 }: StrikePriceProps) {
  return (
    <span className="relative inline-block text-ink-2 tabular-nums">
      <span className="sr-only">Preț tăiat anunțat de magazin: </span>
      {formatMoney(bani, currency)}
      <motion.span
        aria-hidden="true"
        className="absolute inset-x-[-2px] top-1/2 h-[1.5px] origin-left bg-ink-2"
        initial={reveal ? { scaleX: 0 } : false}
        animate={{ scaleX: 1 }}
        transition={{ duration: dur.enter, ease: ease.out, delay }}
      />
    </span>
  );
}
