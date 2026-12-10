import { Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { spring, dur, ease } from "@/motion/tokens";

/** Ce a scris vizitatorul înainte să-și facă cont; căutarea îl preia după conectare. */
export const PENDING_SEARCH_KEY = "tagwatch:pending-search";

/**
 * Căutarea pentru vizitatori: arată ca cea adevărată, dar caută doar cu un cont.
 * La focus deschide o invitație scurtă la cont, iar textul scris se păstrează.
 */
export function LockedSearch() {
  const id = useId();
  const [value, setValue] = useState(() => {
    try {
      return sessionStorage.getItem(PENDING_SEARCH_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      if (value.trim()) sessionStorage.setItem(PENDING_SEARCH_KEY, value.trim());
      else sessionStorage.removeItem(PENDING_SEARCH_KEY);
    } catch {
      /* fără stocare, textul nu se păstrează */
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div ref={rootRef} className="relative" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <label htmlFor={id} className="mb-2 block text-left text-[13px] font-medium leading-5 text-ink/75">
        Numele produsului sau linkul lui
      </label>
      <div className="flex h-16 items-center gap-2 rounded-2xl border border-line-strong bg-surface pl-5 pr-2 shadow-[0_24px_60px_-28px_rgb(47_91_245/0.7)] focus-within:border-link focus-within:ring-4 focus-within:ring-accent/25">
        <Search size={20} className="shrink-0 text-ink-2" aria-hidden="true" />
        <input
          id={id}
          type="search"
          autoComplete="off"
          spellCheck={false}
          placeholder="căști, televizor 55 inch…"
          aria-describedby={`${id}-gate`}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === "Enter" && setOpen(true)}
          className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-ink outline-none placeholder:text-ink-2 [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-12 shrink-0 items-center rounded-xl bg-accent px-5 text-[15px] font-medium text-on-accent transition-[background-color,translate,scale] duration-[120ms] hover:bg-[color-mix(in_srgb,var(--c-accent)_86%,var(--c-ink))] active:scale-[0.96] pointer-fine:hover:-translate-y-px max-[420px]:px-4"
        >
          Caută
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: spring.punchy }}
            exit={{ opacity: 0, y: -6, scale: 0.98, transition: { duration: dur.fast, ease: ease.in } }}
            style={{ transformOrigin: "top center" }}
            className="absolute inset-x-0 top-full z-50 mt-2 rounded-[20px] border border-line bg-surface p-5 text-left shadow-pop sm:p-6"
          >
            <p id={`${id}-gate`} className="text-[17px] font-medium text-ink">
              {value.trim() ? `Ca să cauți „${value.trim()}”, intră în cont` : "Căutarea e în contul tău"}
            </p>
            <p className="mt-1 text-[15px] text-ink-2">
              Contul e gratuit. Cu el urmărești prețul produselor și primești alerte când scad.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                to="/cont-nou"
                className="inline-flex h-11 items-center rounded-lg bg-accent px-4 text-[15px] font-medium text-on-accent transition-[background-color,translate,scale] duration-150 hover:-translate-y-px hover:bg-[color-mix(in_srgb,var(--c-accent)_86%,white)] active:scale-[0.97]"
              >
                Creează cont
              </Link>
              <Link
                to="/conectare"
                className="inline-flex h-11 items-center rounded-lg border border-line-strong px-4 text-[15px] font-medium text-ink transition-[background-color,border-color,translate,scale] duration-150 hover:-translate-y-px hover:border-ink/40 hover:bg-surface-2 active:scale-[0.97]"
              >
                Am deja cont
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
