import { ArrowDownUp, Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { spring } from "@/motion/tokens";

/** „Ordonează”: un buton cu ordinea aleasă, care deschide lista ordinilor (în locul listei standard a browserului). */
export function SortMenu<T extends string>({
  value,
  options,
  onChange,
  label = "Ordonează",
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value) ?? options[0]!;
  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger
        aria-label={`${label}: ${current.label}`}
        className={cn(
          "inline-flex h-11 items-center gap-2 rounded-xl border border-line-strong px-3.5 text-body text-ink transition-colors duration-150 hover:bg-surface-2",
          open && "bg-surface-2",
        )}
      >
        <ArrowDownUp size={16} aria-hidden="true" className="text-ink-2" />
        <span className="hidden text-ink-2 sm:inline">{label}:</span>
        <span className="font-medium">{current.label}</span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={cn("text-ink-2 transition-transform duration-150", open && "rotate-180")}
        />
      </DropdownMenu.Trigger>
      <AnimatePresence>
        {open && (
          <DropdownMenu.Portal forceMount>
            <DropdownMenu.Content asChild align="end" sideOffset={8} forceMount>
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1, transition: spring.punchy }}
                exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } }}
                className="z-50 min-w-56 origin-top-right rounded-xl border border-line bg-surface p-1.5 shadow-[0_24px_60px_-24px_rgb(0_0_0/0.8)]"
              >
                <DropdownMenu.RadioGroup value={value} onValueChange={(v) => onChange(v as T)}>
                  {options.map((o) => (
                    <DropdownMenu.RadioItem
                      key={o.value}
                      value={o.value}
                      className="flex h-11 cursor-pointer select-none items-center gap-2.5 rounded-lg px-3 text-body text-ink outline-none transition-colors duration-150 data-[highlighted]:bg-white/[0.06]"
                    >
                      <span className="flex w-4 justify-center">
                        <DropdownMenu.ItemIndicator>
                          <Check size={16} aria-hidden="true" className="text-link" />
                        </DropdownMenu.ItemIndicator>
                      </span>
                      {o.label}
                    </DropdownMenu.RadioItem>
                  ))}
                </DropdownMenu.RadioGroup>
              </motion.div>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        )}
      </AnimatePresence>
    </DropdownMenu.Root>
  );
}
