import { UserRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo } from "react";
import { Link, NavLink, ScrollRestoration, useLocation, useNavigate, useOutlet } from "react-router";
import { toast } from "sonner";
import { useMe, useSettings } from "@/api/auth";
import { productKey, useAddProduct, useProducts } from "@/api/queries";
import { AccountMenu } from "./AccountMenu";
import { cn } from "@/lib/cn";
import { useHotkeys } from "@/lib/hooks";
import { focusSearch, SearchDockProvider, useSearchDock } from "@/lib/search-dock";
import { crossfade } from "@/motion/presets";
import { spring } from "@/motion/tokens";
import { Logo } from "./Logo";
import { PhotoCredits } from "./PhotoCredits";
import { ProductSearch, type SearchPick } from "./ProductSearch";

const NAV = [
  { to: "/", label: "Produse", end: true, private: false },
  { to: "/alerte", label: "Alerte", end: false, private: true },
];

/** Pe paginile de conectare antetul rămâne simplu: fără căutare și fără butoanele de cont. */
const AUTH_PAGES = ["/conectare", "/cont-nou"];

export function AppShell() {
  const location = useLocation();
  return (
    <SearchDockProvider initialHeroInView={location.pathname === "/"}>
      <Shell />
    </SearchDockProvider>
  );
}

/** Căutarea mică din antet: aceeași căutare, cu adăugare directă și o confirmare scurtă. */
function HeaderSearch() {
  const { data: products } = useProducts();
  const add = useAddProduct();
  const navigate = useNavigate();
  const dock = useSearchDock();
  const tracked = useMemo(() => new Map((products ?? []).map((p) => [productKey(p), p.id])), [products]);
  const onTrack = (pick: SearchPick) => {
    add.mutate(pick, {
      onSuccess: (p) =>
        toast(`Urmărești acum: ${p.title}`, {
          description: "Îi citim prețul în câteva secunde.",
          action: { label: "Deschide", onClick: () => navigate(`/p/${p.id}`) },
        }),
      onError: (e) => toast.error(e.message),
    });
  };
  return (
    <ProductSearch
      compact
      tracked={tracked}
      onTrack={onTrack}
      onOpen={(id) => navigate(`/p/${id}`)}
      inputRef={dock.headerInputRef}
    />
  );
}

function Shell() {
  const location = useLocation();
  const outlet = useOutlet();
  const dock = useSearchDock();
  const { data: me, isPending: meLoading } = useMe();
  const onAuthPage = AUTH_PAGES.includes(location.pathname);
  // Setările vin devreme: formularul de alertă pornește de la pragul din profil.
  useSettings(Boolean(me));
  // Căutarea e doar pentru conturi; vizitatorii o văd în pagina principală, unde îi invită să intre în cont.
  const docked = !dock.heroInView && Boolean(me) && !onAuthPage;
  const onProduct = location.pathname.startsWith("/p/");

  useHotkeys(
    useMemo<Record<string, () => void>>(
      () => {
        const none: Record<string, () => void> = {};
        if (!me) return none;
        return { n: () => focusSearch(dock), "/": () => focusSearch(dock) };
      },
      [dock, me],
    ),
  );

  return (
    <div className="relative flex min-h-dvh flex-col">
      {/* Lumina antetului coboară peste pagina de produs: intră de sus, ca o revărsare. */}
      <AnimatePresence>
        {onProduct && (
          <motion.div
            key="bleed"
            aria-hidden="true"
            className="header-bleed pointer-events-none absolute inset-x-0 top-0 -z-10 h-[680px] origin-top"
            initial={{ opacity: 0, scaleY: 0.35 }}
            animate={{ opacity: 1, scaleY: 1, transition: { duration: 0.9, ease: [0.22, 1, 0.36, 1] } }}
            exit={{ opacity: 0, transition: { duration: 0.25 } }}
          />
        )}
      </AnimatePresence>
      <a
        href="#main"
        className="fixed left-3 top-3 z-[60] -translate-y-16 rounded-md bg-ink px-3 py-2 text-sm font-medium text-on-ink focus:translate-y-0"
      >
        Sari la conținut
      </a>
      <header className="app-header sticky top-0 z-30" data-bleed={onProduct ? "" : undefined}>
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:gap-4 sm:px-6">
          <Link to="/" aria-label="Tagwatch, pagina principală" className="shrink-0 rounded-md">
            <Logo />
          </Link>
          <nav aria-label="Principal" className="flex shrink-0 items-center gap-1">
            {NAV.filter((item) => !item.private || me).map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "relative flex h-11 items-center px-2 text-[15px] font-medium transition-colors duration-150 sm:px-3",
                    isActive ? "text-ink" : "text-ink/65 hover:text-ink",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {item.label}
                    {isActive && (
                      <motion.span
                        layoutId="nav-indicator"
                        className="absolute inset-x-2 -bottom-[11px] h-0.5 rounded-full bg-link sm:inset-x-3"
                        transition={spring.punchy}
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="flex min-w-0 flex-1 justify-end">
            <AnimatePresence initial={false}>
              {docked && (
                <motion.div
                  key="dock"
                  className="w-full max-w-md origin-right"
                  initial={{ opacity: 0, y: -18, scaleX: 0.6, filter: "blur(6px)" }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scaleX: 1,
                    filter: "blur(0px)",
                    transition: { ...spring.punchy, opacity: { duration: 0.2 }, filter: { duration: 0.25 } },
                  }}
                  exit={{ opacity: 0, y: -14, scaleX: 0.8, filter: "blur(4px)", transition: { duration: 0.16 } }}
                >
                  <HeaderSearch />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <span
            className="hidden h-6 shrink-0 items-center rounded-full border border-white/15 bg-white/5 px-2 text-xs text-ink/70 xl:inline-flex"
            title="Datele sunt simulate până pornește backend-ul."
          >
            Date demo
          </span>
          {!meLoading && !onAuthPage && (
            me ? (
              <AccountMenu user={me} />
            ) : (
              <Link
                to="/conectare"
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-accent px-3.5 text-[15px] font-medium text-on-accent transition-[background-color,translate] duration-150 hover:-translate-y-px hover:bg-[color-mix(in_srgb,var(--c-accent)_86%,white)] active:translate-y-0 active:scale-[0.97]"
              >
                <UserRound size={17} aria-hidden="true" />
                Contul meu
              </Link>
            )
          )}
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {/* Frequency of use: navigarea între pagini e doar un crossfade scurt. */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={location.pathname} variants={crossfade} initial="hidden" animate="shown" exit="exit">
            {outlet}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-[13px] text-ink-2 sm:px-6">
          <p>
            Tagwatch urmărește prețurile din Carrefour, Elefant, epantofi, f64, Forit, JYSK, Mobexpert, Notino, Ozone și About You.
            {import.meta.env.MODE === "mock" && " Datele afișate acum sunt demonstrative."}
            <span className="ml-2 hidden sm:inline">
              Scurtături: <kbd className="font-mono">N</kbd> produs nou, <kbd className="font-mono">/</kbd> caută.
            </span>
          </p>
          <PhotoCredits />
        </div>
      </footer>
      <ScrollRestoration />
    </div>
  );
}
