import type { TargetAndTransition, Variants } from "motion/react";
import { dur, ease, spring, stagger } from "./tokens";

/** Apăsare cu anticipare: butonul se strânge puțin înainte de acțiune. Se anulează dacă pointerul iese. */
export const pressTap: TargetAndTransition = {
  scale: 0.96,
  y: 1,
  transition: { duration: dur.press, ease: ease.out },
};

/** Rând de listă cu stagger. Doar primele `stagger.max` sunt animate, restul apar direct. */
export const listItem: Variants = {
  hidden: { opacity: 0, y: 22, scale: 0.95 },
  shown: (i: number) =>
    i >= stagger.max
      ? { opacity: 1, y: 0, scale: 1, transition: { duration: 0 } }
      : {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { ...spring.punchy, opacity: { duration: dur.base, ease: ease.out }, delay: i * stagger.step },
        },
  exit: { opacity: 0, x: -12, transition: { duration: dur.fast, ease: ease.in } },
};

/** Apariție din punctul de origine (popover, meniu): crește din butonul apăsat. */
export const popFromOrigin: Variants = {
  hidden: { opacity: 0, scale: 0.9 },
  shown: { opacity: 1, scale: 1, transition: spring.punchy },
  exit: { opacity: 0, scale: 0.97, transition: { duration: dur.fast, ease: ease.in } },
};

/** Exagerare: verdictul apare puțin prea mare, apoi se așază. */
export const verdictPop: Variants = {
  hidden: { opacity: 0, scale: 0.6 },
  shown: {
    opacity: 1,
    scale: [0.6, 1.16, 1],
    transition: { duration: dur.enter, times: [0, 0.6, 1], ease: ease.out },
  },
  rest: { opacity: 1, scale: 1 },
};

/** Acțiune secundară: clopoțelul sună scurt când setezi o alertă. */
export const bellRing: TargetAndTransition = {
  rotate: [0, -18, 14, -8, 4, 0],
  transition: { duration: dur.enter, ease: ease.inOut },
};

/** Squash and stretch: clopoțelul se turtește la apăsare și revine cu spring. */
export const bellSquash: TargetAndTransition = {
  scaleX: 1.14,
  scaleY: 0.86,
  transition: { duration: dur.press, ease: ease.out },
};

export const crossfade: Variants = {
  hidden: { opacity: 0, y: 12 },
  shown: { opacity: 1, y: 0, transition: { ...spring.snappy, opacity: { duration: dur.fast, ease: ease.out } } },
  exit: { opacity: 0, y: -6, transition: { duration: dur.fast, ease: ease.in } },
};

/** Intrarea capului de pagină, o dată pe sesiune: fiecare rând urcă din estompare, pe rând. */
export const heroRise: Variants = {
  hidden: { opacity: 0, y: 26, filter: "blur(10px)" },
  shown: (i: number) => ({
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { ...spring.punchy, opacity: { duration: 0.35, ease: ease.out }, filter: { duration: 0.4, ease: ease.out }, delay: 0.05 + i * 0.08 },
  }),
};

export { spring };
