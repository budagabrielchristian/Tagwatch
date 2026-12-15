import { useProducts, useTrending } from "@/api/queries";
import { Button } from "@/components/Button";
import { ProductCard } from "@/components/ProductCard";
import { isTop, WatchersFlame } from "@/components/WatchersFlame";
import { useFirstTime } from "@/lib/seen";

const GRID = "grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 lg:grid-cols-4";

/** Cele mai urmărite produse de pe Tagwatch, cu focul mai mare la cele urmărite de mai multe persoane. */
export function Trending() {
  const { data, isPending, isError, refetch } = useTrending();
  const animateIn = useFirstTime("trending-list", { persist: false });
  // Ca alerta din card să meargă doar la produsele tale.
  useProducts();
  const max = Math.max(1, ...(data ?? []).map((p) => p.watchers));

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-[28px] font-medium leading-tight tracking-[-0.03em] text-ink sm:text-4xl">Trending</h1>
        <p className="mt-3 max-w-[64ch] text-body leading-6 text-ink-2">
          Produsele urmărite de cele mai multe persoane pe Tagwatch. Focul e mai mare cu cât le urmăresc mai mulți.
        </p>
      </header>

      {isPending && (
        <ul className={GRID} aria-label="Se încarcă">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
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
      {data && data.length === 0 && <p className="text-body text-ink-2">Încă nu urmărește nimeni vreun produs.</p>}
      {data && data.length > 0 && (
        <ul className={GRID}>
          {data.map((p, i) => (
            <ProductCard
              key={p.id}
              product={p}
              index={i}
              animateIn={animateIn}
              readOnly={!p.mine}
              highlight={isTop(i, p.watchers)}
              badge={<WatchersFlame watchers={p.watchers} max={max} top={isTop(i, p.watchers)} />}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
