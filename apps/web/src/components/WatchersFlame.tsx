import { useId } from "react";
import { cn } from "@/lib/cn";

/** „1 persoană”, „3 persoane”, „25 de persoane”. */
export function peopleText(n: number): string {
  if (n === 1) return "1 persoană";
  const rest = n % 100;
  return `${n} ${rest >= 1 && rest <= 19 ? "" : "de "}persoane`;
}

/**
 * Cât de mare e focul: după numărul de conturi, pe o scară logaritmică față de cel mai urmărit produs din listă
 * (de la 10 la 100 se vede, de la 100 la 110 aproape deloc). Între 12 și 22 de pixeli, ca să încapă în pastilă.
 */
export function flameSize(watchers: number, max: number): number {
  if (max <= 1 || watchers <= 1) return 12;
  return Math.round(12 + 10 * (Math.log(watchers) / Math.log(max)));
}

/** Cel mai urmărit produs e primul din listă, dacă îl urmăresc măcar două persoane (cu una, nu e „cel mai”). */
export const isTop = (index: number, watchers: number) => index === 0 && watchers >= 2;

/** Focul desenat: flacăra de afară, de la galben la roșu, și miezul aproape alb. */
function FlameIcon({ size, lit }: { size: number; lit: boolean }) {
  const id = useId();
  return (
    <svg
      // Puțin mai scundă decât desenul: lățimea rămâne, înălțimea scade cu 15%.
      width={Math.round(size * 0.75)}
      height={Math.round(size * 0.85)}
      viewBox="0 0 24 32"
      preserveAspectRatio="none"
      className={cn("shrink-0 overflow-visible", lit && "flame-glow")}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-out`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd666" />
          <stop offset="0.5" stopColor="#ff8a1f" />
          <stop offset="1" stopColor="#f2402f" />
        </linearGradient>
        <linearGradient id={`${id}-in`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6cf" />
          <stop offset="1" stopColor="#ffc93d" />
        </linearGradient>
      </defs>
      <g className={lit ? "flame-flicker" : undefined}>
        <path
          fill={`url(#${id}-out)`}
          d="M12 1C12.6 5.4 15.2 7.6 17.3 10.6 19.2 13.3 20 15.6 20 18.6 20 24.9 16.4 29 12 29 7.6 29 4 24.9 4 18.9 4 15.8 5.2 13.2 7.3 11.1 7.4 13.4 8.4 15 9.9 15.8 9.3 10.6 10.2 5.3 12 1Z"
        />
        <path
          className={lit ? "flame-core" : undefined}
          fill={`url(#${id}-in)`}
          d="M12.4 14C13.2 17 16 18.6 16 22.4 16 25.4 14.2 27.4 12 27.4 9.8 27.4 8 25.6 8 23.2 8 21 9.1 19.6 10.4 18.6 10.5 19.8 11 20.6 11.8 21 11.6 18.4 11.8 16 12.4 14Z"
        />
      </g>
    </svg>
  );
}

/**
 * Eticheta de peste poză: focul și câte persoane urmăresc produsul. `top`: cel mai urmărit produs, cu focul viu
 * (pâlpâie, scoate scântei) și „Cel mai urmărit” scris lângă. Cu mișcarea redusă din sistem, focul stă pe loc.
 */
export function WatchersFlame({ watchers, max, top = false, className }: { watchers: number; max: number; top?: boolean; className?: string }) {
  const size = top ? 22 : flameSize(watchers, max);
  return (
    <span
      className={cn(
        "relative inline-flex items-center gap-1.5 rounded-full py-1 pl-2 pr-3 text-meta font-semibold text-white backdrop-blur-md",
        // Cel mai urmărit: animația (pâlpâitul, scânteile) rămâne în chenarul pastilei.
        top ? "flame-pill-top overflow-hidden" : "bg-black/55 ring-1 ring-white/10",
        className,
      )}
      title={`${peopleText(watchers)} ${watchers === 1 ? "îl urmărește" : "îl urmăresc"}`}
    >
      <span className="relative inline-flex">
        <FlameIcon size={size} lit={top} />
        {top && (
          <span className="pointer-events-none absolute inset-x-0 top-0" aria-hidden="true">
            <span className="flame-spark" style={{ left: "30%", animationDelay: "0s" }} />
            <span className="flame-spark" style={{ left: "60%", animationDelay: "0.7s" }} />
            <span className="flame-spark" style={{ left: "45%", animationDelay: "1.4s" }} />
          </span>
        )}
      </span>
      <span className="tabular-nums" aria-hidden="true">
        {watchers}
      </span>
      {top && <span className="font-medium text-white/85" aria-hidden="true">· Cel mai urmărit</span>}
      <span className="sr-only">
        {top ? "Cel mai urmărit: " : ""}
        {peopleText(watchers)} {watchers === 1 ? "îl urmărește" : "îl urmăresc"}
      </span>
    </span>
  );
}
