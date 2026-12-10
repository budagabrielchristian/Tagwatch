import type { StoreCode } from "@tagwatch/shared";
import { motion } from "motion/react";
import { createPortal } from "react-dom";
import { StoreChip } from "./StoreChip";
import { dur, ease } from "@/motion/tokens";

export interface Flight {
  key: string;
  from: DOMRect;
  to: DOMRect | null;
  store: StoreCode;
  label: string;
}

/**
 * Arcs: cardul nou zboară din câmpul de link spre locul lui din listă pe o curbă, nu în linie dreaptă.
 * Curba vine din curbe diferite pe cele două axe: x pornește repede, y accelerează spre final.
 */
export function FlyingGhost({ flight, onDone }: { flight: Flight; onDone: () => void }) {
  const { from, to } = flight;
  if (!to) return null;
  return createPortal(
    <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-50 flex h-10 max-w-80 items-center gap-2 rounded-xl border border-line bg-surface px-3 shadow-pop"
      initial={{ x: from.left, y: from.top, opacity: 1, scale: 1 }}
      animate={{ x: to.left + 16, y: to.top + 10, scale: 0.97, opacity: [1, 1, 0.9] }}
      transition={{
        x: { duration: dur.enter, ease: ease.out },
        y: { duration: dur.enter, ease: ease.in },
        scale: { duration: dur.enter, ease: ease.inOut },
        opacity: { duration: dur.enter },
      }}
      onAnimationComplete={onDone}
    >
      <StoreChip store={flight.store} />
      <span className="truncate text-sm font-medium text-ink">{flight.label}</span>
    </motion.div>,
    document.body,
  );
}
