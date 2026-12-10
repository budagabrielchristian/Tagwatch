import type { Transition } from "motion/react";

/**
 * Tokenurile de mișcare Tagwatch.
 * Timing: fiecare animație de UI durează cel mult 300ms. Secvențele lungi se compun din pași scurți.
 */
export const dur = {
  /** Apăsare. */
  press: 0.1,
  /** Hover, crossfade, acțiuni dese. */
  fast: 0.15,
  /** Majoritatea tranzițiilor. */
  base: 0.2,
  /** Intrări mari: dialog, card nou. */
  enter: 0.28,
} as const;

type Bezier = [number, number, number, number];

/** Slow in, slow out. Niciodată `linear`, cu excepția spinner-elor. */
export const ease: Record<"out" | "inOut" | "in", Bezier> = {
  out: [0.22, 1, 0.36, 1],
  inOut: [0.65, 0, 0.35, 1],
  in: [0.55, 0, 1, 0.45],
};

/** Spring-uri cu durată vizuală fixă, ca să respecte plafonul de 300ms. */
export const spring = {
  /** Răspuns ferm, cu un recul mic. */
  snappy: { type: "spring", visualDuration: 0.22, bounce: 0.25 },
  /** Exagerare și follow-through. */
  bouncy: { type: "spring", visualDuration: 0.3, bounce: 0.5 },
  /** Intrări: ajunge repede și trece puțin de țintă, apoi se așază. */
  punchy: { type: "spring", visualDuration: 0.3, bounce: 0.32 },
  /** Deplasări mari, sheet-uri. */
  gentle: { type: "spring", visualDuration: 0.28, bounce: 0.15 },
} satisfies Record<string, Transition>;

/** Staggering: elementele intră pe rând, dar doar primele câteva sunt animate. */
export const stagger = {
  step: 0.045,
  max: 8,
} as const;
