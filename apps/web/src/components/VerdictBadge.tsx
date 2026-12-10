import type { VerdictCode } from "@tagwatch/shared";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { VERDICT_META } from "@/lib/verdict-copy";
import { verdictPop } from "@/motion/presets";

interface VerdictBadgeProps {
  code: VerdictCode;
  /** Exagerare: prima oară când e văzut, badge-ul apare puțin prea mare, apoi se așază. */
  reveal?: boolean;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Von Restorff: într-o interfață gri, iconița colorată e singurul element care iese în evidență.
 * Textul rămâne în culoarea textului; sensul nu stă niciodată doar în culoare.
 */
export function VerdictBadge({ code, reveal = false, size = "sm", className }: VerdictBadgeProps) {
  const meta = VERDICT_META[code];
  const Icon = meta.icon;
  return (
    <motion.span
      variants={verdictPop}
      initial={reveal ? "hidden" : "rest"}
      animate={reveal ? "shown" : "rest"}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface-2 font-medium text-ink",
        size === "sm" ? "h-7 px-2.5 text-[13px]" : "h-8 px-3 text-sm",
        className,
      )}
    >
      <Icon size={size === "sm" ? 14 : 16} strokeWidth={2.25} style={{ color: meta.color }} aria-hidden="true" />
      {meta.label}
    </motion.span>
  );
}
