import { motion } from "motion/react";
import { ToggleGroup } from "radix-ui";
import { cn } from "@/lib/cn";
import { dur, ease } from "@/motion/tokens";

export type Range = "30" | "90" | "365" | "all";

/** Hick: doar patru opțiuni. */
const OPTIONS: Array<{ value: Range; label: string; long: string }> = [
  { value: "30", label: "30z", long: "Ultimele 30 de zile" },
  { value: "90", label: "90z", long: "Ultimele 90 de zile" },
  { value: "365", label: "1an", long: "Ultimul an" },
  { value: "all", label: "Tot", long: "Tot istoricul" },
];

/** Frequency of use: comutatorul se folosește des, deci indicatorul alunecă scurt (150ms), fără bounce. */
export function RangeToggle({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as Range)}
      aria-label="Interval"
      className="inline-flex rounded-md border border-line bg-surface-2 p-0.5"
    >
      {OPTIONS.map((o) => (
        <ToggleGroup.Item
          key={o.value}
          value={o.value}
          aria-label={o.long}
          className={cn(
            "relative h-9 min-w-11 rounded px-2.5 text-xs font-medium tabular-nums transition-colors duration-150",
            value === o.value ? "text-ink" : "text-ink-2 hover:text-ink",
          )}
        >
          {value === o.value && (
            <motion.span
              layoutId="range-indicator"
              className="absolute inset-0 rounded bg-surface shadow-card"
              transition={{ duration: dur.fast, ease: ease.inOut }}
            />
          )}
          <span className="relative">{o.label}</span>
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
