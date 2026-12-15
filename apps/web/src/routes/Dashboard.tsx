import { parseProductUrl, titleFromUrl, type ProductSummary } from "@tagwatch/shared";
import { ArrowRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { Link, useNavigate } from "react-router";
import { useMe } from "@/api/auth";
import { LockedSearch } from "@/components/LockedSearch";
import { toast } from "sonner";
import { ApiError } from "@/api/client";
import { productKey, useAddProduct, useProducts, useTrending } from "@/api/queries";
import { Button, ButtonLink } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { FieldLayer } from "@/components/FieldLayer";
import { GuestIntro } from "@/components/GuestIntro";
import { FlyingGhost, type Flight } from "@/components/FlyingGhost";
import { ProductSearch, type SearchPick } from "@/components/ProductSearch";
import { ProductCard } from "@/components/ProductCard";
import { isTop, WatchersFlame } from "@/components/WatchersFlame";
import { formatMoney } from "@/lib/format";
import { useSearchDock } from "@/lib/search-dock";
import { heroRise } from "@/motion/presets";
import { useFirstTime } from "@/lib/seen";

/** Patru produse pe rând pe ecranele late. */
const GRID = "grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:grid-cols-4";

/** Pe prima pagină stau doar ultimele produse adăugate (un rând); restul sunt în „Produsele mele”. */
const HOME_LIMIT = 4;

/** Prima pagină: vizitatorii văd căutarea (care cere cont), cei conectați lista lor. */
export function Dashboard() {
  const { data: me, isPending } = useMe();
  if (isPending) return <div className="min-h-[70vh]" aria-busy="true" />;
  return me ? <MemberHome /> : <GuestHome />;
}

function HomeHero({ heroIn, searchRef, children }: { heroIn: boolean; searchRef?: Ref<HTMLDivElement>; children: ReactNode }) {
  return (
    <section
      aria-labelledby="add-heading"
      className="hero-field relative z-10 -mx-1 rounded-[28px] px-5 pb-12 pt-14 text-center sm:mx-0 sm:px-10 sm:pb-16 sm:pt-20"
    >
      <FieldLayer />
      <motion.h1
        variants={heroRise}
        custom={0}
        initial={heroIn ? "hidden" : false}
        animate="shown"
        id="add-heading"
        className="mx-auto max-w-[16ch] text-[clamp(2.25rem,5.6vw,4rem)] font-normal leading-[1.02] tracking-[-0.04em] text-ink"
      >
        Prețul real din spatele reducerii
      </motion.h1>
      <motion.p
        variants={heroRise}
        custom={1}
        initial={heroIn ? "hidden" : false}
        animate="shown"
        className="mx-auto mt-5 max-w-[52ch] text-balance text-lead leading-7 text-ink/80"
      >
        Lipește linkul unui produs. Îi urmărim prețul zilnic și îți arătăm dacă reducerea e reală sau prețul a fost
        umflat înainte.
      </motion.p>
      <motion.div
        ref={searchRef}
        variants={heroRise}
        custom={2}
        initial={heroIn ? "hidden" : false}
        animate="shown"
        className="relative z-20 mx-auto mt-9 max-w-2xl"
      >
        {children}
      </motion.div>
    </section>
  );
}

function GuestHome() {
  const heroIn = useFirstTime("hero-enter", { persist: false });
  return (
    <div className="flex flex-col gap-20 sm:gap-28">
      <HomeHero heroIn={heroIn}>
        <LockedSearch />
      </HomeHero>
      <GuestIntro />
    </div>
  );
}

function MemberHome() {
  const { data: products, isLoading, isError, refetch } = useProducts();
  const add = useAddProduct();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const animateIn = useFirstTime("dashboard-list", { persist: false });
  const [flight, setFlight] = useState<Flight | null>(null);
  const addedThisSession = useRef(new Set<string>());
  const prevStates = useRef(new Map<string, ProductSummary["scrape"]>());

  // Când căutarea mare iese din ecran, antetul o preia (vezi AppShell).
  const dock = useSearchDock();
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const heroIn = useFirstTime("hero-enter", { persist: false });
  const { setHeroInView } = dock;
  useLayoutEffect(() => {
    const el = searchWrapRef.current;
    if (!el) return;
    // Poziția de acum, imediat: observatorul răspunde abia la cadrul următor, iar până atunci antetul ar putea arăta
    // căutarea mică deși cea mare e pe ecran.
    const r = el.getBoundingClientRect();
    setHeroInView(r.bottom > 64 && r.top < window.innerHeight);
    const io = new IntersectionObserver(([e]) => setHeroInView(!!e?.isIntersecting), { rootMargin: "-64px 0px 0px 0px" });
    io.observe(el);
    return () => {
      io.disconnect();
      setHeroInView(false);
    };
  }, [setHeroInView]);

  const tracked = useMemo(() => new Map((products ?? []).map((p) => [productKey(p), p.id])), [products]);

  const onTrack = ({ url, title, imageUrl, variant }: SearchPick, from: DOMRect) => {
    const parsed = parseProductUrl(url);
    if (!parsed) return;
    const key = productKey(parsed);
    if (!reduceMotion) {
      setFlight({ key, from, to: null, store: parsed.store, label: title ?? titleFromUrl(url) ?? parsed.externalId });
    }
    addedThisSession.current.add(key);
    add.mutate({ url, title, imageUrl, variant }, {
      onError: (e) => {
        setFlight(null);
        const id = e instanceof ApiError ? e.data?.existingId : undefined;
        toast.error(e.message, id ? { action: { label: "Deschide", onClick: () => navigate(`/p/${id}`) } } : undefined);
      },
    });
  };

  // Ținta zborului: rândul nou, după ce a apărut în listă.
  useLayoutEffect(() => {
    if (!flight || flight.to) return;
    const el = document.querySelector(`[data-product-key="${CSS.escape(flight.key)}"]`);
    if (el) setFlight({ ...flight, to: el.getBoundingClientRect() });
  }, [flight, products]);

  // Dacă rândul nu apare (de exemplu, e ascuns de filtru), zborul se anulează, ca rândul să nu rămână invizibil.
  useEffect(() => {
    if (!flight) return;
    const t = setTimeout(() => setFlight(null), 1200);
    return () => clearTimeout(t);
  }, [flight?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Peak-end: finalul adăugării e o confirmare cu prețul găsit.
  useEffect(() => {
    for (const p of products ?? []) {
      const key = productKey(p);
      const before = prevStates.current.get(key);
      prevStates.current.set(key, p.scrape);
      if (!addedThisSession.current.has(key) || before === undefined || before === "done") continue;
      if (p.scrape === "done") {
        addedThisSession.current.delete(key);
        toast(
          p.priceBani != null ? `Gata: ${formatMoney(p.priceBani, p.currency)}` : "Gata: produsul nu e în stoc acum",
          {
            description: "Îi verificăm prețul în fiecare zi. Pune o alertă din clopoțel ca să afli când scade.",
            action: { label: "Deschide", onClick: () => navigate(`/p/${p.id}`) },
          },
        );
      }
    }
  }, [products, navigate]);

  // Lista vine cu cele mai noi întâi, deci un produs abia adăugat rămâne mereu printre cele arătate.
  const visible = (products ?? []).slice(0, HOME_LIMIT);
  const more = (products?.length ?? 0) - visible.length;
  const toAll = (e: React.MouseEvent) => {
    e.preventDefault();
    navigate("/produse");
  };

  return (
    <div className="flex flex-col gap-12">
      <HomeHero heroIn={heroIn} searchRef={searchWrapRef}>
        <ProductSearch
          tracked={tracked}
          onTrack={onTrack}
          onOpen={(id) => navigate(`/p/${id}`)}
          inputRef={dock.heroInputRef}
        />
      </HomeHero>

      <section aria-labelledby="list-heading" className="dots-ground flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="list-heading" className="text-2xl font-normal tracking-[-0.03em] text-ink">
            Produsele mele
            <span className="sr-only">: </span>
            {products && <span className="ml-1.5 font-normal text-ink-2 tabular-nums">{products.length}</span>}
          </h2>
          {products && products.length > 0 && (
            <Link to="/produse" className="inline-flex h-11 items-center gap-1.5 text-body text-link underline-offset-4 hover:underline">
              Toate produsele
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          )}
        </div>

        {isLoading && (
          <ul className={GRID} aria-label="Se încarcă">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="h-[400px] animate-pulse rounded-lg bg-surface-2" />
            ))}
          </ul>
        )}

        {isError && (
          <div className="flex items-center justify-between gap-4 rounded-lg border border-line bg-surface p-5">
            <p className="text-base text-ink">Nu am putut încărca produsele.</p>
            <Button variant="secondary" onClick={() => void refetch()}>
              Încearcă din nou
            </Button>
          </div>
        )}

        {products && products.length === 0 && <EmptyState />}

        {products && products.length > 0 && (
          <ul className={GRID}>
            <AnimatePresence initial={false}>
              {visible.map((p, i) => (
                <ProductCard
                  key={productKey(p)}
                  product={p}
                  index={i}
                  animateIn={animateIn}
                  hidden={flight?.key === productKey(p)}
                />
              ))}
            </AnimatePresence>
          </ul>
        )}

        {more > 0 && (
          <div className="flex justify-center">
            <ButtonLink href="/produse" onClick={toAll}>
              Vezi toate produsele ({products!.length})
            </ButtonLink>
          </div>
        )}
      </section>

      <TrendingSection />

      {flight && <FlyingGhost flight={flight} onDone={() => setFlight(null)} />}
    </div>
  );
}

/** Sub „Produsele mele”: primele 4 cele mai urmărite produse, cu legătura spre toate. */
function TrendingSection() {
  const { data } = useTrending(HOME_LIMIT);
  const navigate = useNavigate();
  if (!data?.length) return null;
  const max = Math.max(1, ...data.map((p) => p.watchers));
  const toAll = (e: React.MouseEvent) => {
    e.preventDefault();
    navigate("/trending");
  };
  return (
    <section aria-labelledby="trending-heading" className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="trending-heading" className="text-2xl font-normal tracking-[-0.03em] text-ink">
          Trending
        </h2>
        <Link to="/trending" className="inline-flex h-11 items-center gap-1.5 text-body text-link underline-offset-4 hover:underline">
          Cele mai urmărite
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <ul className={GRID}>
        {data.map((p, i) => (
          <ProductCard
            key={p.id}
            product={p}
            index={i}
            animateIn={false}
            readOnly={!p.mine}
            highlight={isTop(i, p.watchers)}
            badge={<WatchersFlame watchers={p.watchers} max={max} top={isTop(i, p.watchers)} />}
          />
        ))}
      </ul>
      <div className="flex justify-center">
        <ButtonLink href="/trending" onClick={toAll}>
          Vezi toate produsele
        </ButtonLink>
      </div>
    </section>
  );
}
