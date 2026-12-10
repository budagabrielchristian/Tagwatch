import { motion } from "motion/react";
import { dur, ease } from "@/motion/tokens";

/** Peak-end: și ecranul gol e îngrijit. Spune ce face aplicația și ce urmează. */
export function EmptyState() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: dur.enter, ease: ease.out }}
      className="flex flex-col items-center rounded-[20px] bg-surface-2 px-6 py-16 text-center"
    >
      <svg width="132" height="48" viewBox="0 0 132 48" fill="none" aria-hidden="true" className="mb-5">
        <path d="M4 14h30v12h28v-8h22v20h44" stroke="var(--c-ink-2)" strokeOpacity="0.5" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="128" cy="38" r="4" fill="var(--c-ink)" stroke="var(--c-surface)" strokeWidth="2" />
      </svg>
      <h2 className="text-xl font-medium tracking-[-0.02em] text-ink">Niciun produs urmărit încă</h2>
      <p className="mt-2 max-w-sm text-base text-ink/80">
        Caută mai sus un produs după nume. Îi salvăm prețul în fiecare zi și, când apare o reducere, îți spunem dacă e
        reală.
      </p>
    </motion.div>
  );
}
