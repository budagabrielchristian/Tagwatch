import { addDays, computeVerdict, todayIso, type PricePoint } from "@tagwatch/shared";
import { Bell, LineChart, Search } from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router";
import { ButtonLink } from "@/components/Button";
import { PriceChart } from "@/components/chart/PriceChart";
import { VerdictCard } from "@/components/VerdictCard";
import { VERDICT_META } from "@/lib/verdict-copy";

/**
 * Un exemplu inventat, fără produs sau magazin real: prețul stă la 2.999 lei, urcă la 3.699 lei cu o lună și ceva
 * înainte, apoi „scade” înapoi la 2.999 lei cu prețul tăiat de 3.699 lei. Verdictul îl dă chiar detectorul site-ului.
 */
function exampleHistory(today: string): PricePoint[] {
  const out: PricePoint[] = [];
  for (let d = -89; d <= 0; d++) {
    const priceBani = d < -45 ? 299900 : d < -2 ? 369900 : 299900;
    out.push({ day: addDays(today, d), priceBani, listPriceBani: d >= -2 ? 369900 : null });
  }
  return out;
}

const STEPS = [
  {
    icon: Search,
    title: "Cauți produsul",
    text: "Scrii numele sau lipești linkul de la magazin. Îl găsim și la celelalte magazine pe care le citim.",
  },
  {
    icon: LineChart,
    title: "Îi citim prețul zilnic",
    text: "Păstrăm câte un preț pe zi și comparăm fiecare reducere cu cel mai mic preț din cele 30 de zile de dinainte.",
  },
  {
    icon: Bell,
    title: "Afli când merită",
    text: "Pui o alertă și primești un mesaj pe email sau pe Telegram când prețul scade sau produsul revine în stoc.",
  },
] as const;

/** Ce vede pe prima pagină cine n-are cont, sub căutare: un exemplu, pașii și invitația la cont. */
export function GuestIntro() {
  const navigate = useNavigate();
  const today = todayIso();
  const history = useMemo(() => exampleHistory(today), [today]);
  const verdict = useMemo(() => computeVerdict(history, today), [history, today]);
  const go = (to: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    navigate(to);
  };

  return (
    <>
      <section aria-labelledby="example-heading" className="grid items-center gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-4">
          <p className="text-meta text-ink-2">Exemplu, cu prețuri inventate</p>
          <h2 id="example-heading" className="text-[clamp(1.75rem,3.2vw,2.5rem)] font-normal leading-[1.1] tracking-[-0.03em] text-ink">
            Același preț, scris ca reducere de 19%
          </h2>
          <p className="max-w-[52ch] text-base leading-7 text-ink/80">
            Un televizor costă 2.999 lei luni la rând. Cu o lună și ceva înainte de promoție prețul urcă la 3.699 lei, apoi
            „scade” înapoi, cu prețul vechi tăiat. Pe etichetă e reducere; în istoricul prețului se vede că nu e.
          </p>
        </div>
        <div className="min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <PriceChart
            history={history}
            currency="RON"
            range="90"
            verdict={verdict}
            drawIn={false}
            dotColor={verdict ? VERDICT_META[verdict.code].color : "var(--c-ink)"}
          />
          {verdict && (
            <div className="mt-4">
              <VerdictCard verdict={verdict} currency="RON" reveal={false} />
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="steps-heading" className="flex flex-col gap-8">
        <h2 id="steps-heading" className="text-[clamp(1.75rem,3.2vw,2.5rem)] font-normal leading-[1.1] tracking-[-0.03em] text-ink">
          Cum funcționează
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/15 text-link" aria-hidden="true">
                  <s.icon size={18} />
                </span>
                <span className="text-meta tabular-nums text-ink-2">Pasul {i + 1}</span>
              </div>
              <h3 className="text-lg font-medium tracking-[-0.02em] text-ink">{s.title}</h3>
              <p className="text-body leading-6 text-ink-2">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="join-heading"
        className="flex flex-col items-start gap-6 rounded-2xl border border-line bg-surface p-6 sm:p-10 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex max-w-[46ch] flex-col gap-3">
          <h2 id="join-heading" className="text-2xl font-normal tracking-[-0.03em] text-ink">
            Contul e gratuit
          </h2>
          <p className="text-base leading-7 text-ink/80">
            Nu luăm comisioane de la magazine și nu avem linkuri afiliate, așa că verdictul nu depinde de cine vinde.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/cont-nou" onClick={go("/cont-nou")}>
            Fă-ți cont
          </ButtonLink>
          <ButtonLink href="/conectare" onClick={go("/conectare")} variant="secondary">
            Am deja cont
          </ButtonLink>
        </div>
      </section>
    </>
  );
}
