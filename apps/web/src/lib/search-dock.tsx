import { createContext, useContext, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";

/**
 * Căutarea are două locuri: mare, în capul paginii de produse, și compactă, în antet.
 * Antetul o arată când cea mare nu se vede (pagina e derulată, sau suntem pe altă pagină).
 */
interface SearchDock {
  heroInView: boolean;
  setHeroInView: (v: boolean) => void;
  heroInputRef: RefObject<HTMLInputElement | null>;
  headerInputRef: RefObject<HTMLInputElement | null>;
}

const Ctx = createContext<SearchDock | null>(null);

export function SearchDockProvider({ initialHeroInView, children }: { initialHeroInView: boolean; children: ReactNode }) {
  const [heroInView, setHeroInView] = useState(initialHeroInView);
  const heroInputRef = useRef<HTMLInputElement | null>(null);
  const headerInputRef = useRef<HTMLInputElement | null>(null);
  const value = useMemo(() => ({ heroInView, setHeroInView, heroInputRef, headerInputRef }), [heroInView]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSearchDock(): SearchDock {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSearchDock în afara SearchDockProvider");
  return v;
}

/** Duce cursorul în căutarea vizibilă acum. */
export function focusSearch(dock: SearchDock) {
  (dock.heroInView ? dock.heroInputRef : dock.headerInputRef).current?.focus();
}
