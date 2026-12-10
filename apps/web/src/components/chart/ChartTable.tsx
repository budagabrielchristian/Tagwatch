import type { Currency, PricePoint } from "@tagwatch/shared";
import { useMemo } from "react";
import type { Range } from "@/components/RangeToggle";
import { formatDay, formatMoney } from "@/lib/format";

interface Period {
  from: string;
  to: string;
  priceBani: number | null;
  listPriceBani: number | null;
}

/** Comprimă zilele consecutive cu același preț în perioade, ca tabelul să rămână scurt. */
export function toPeriods(points: PricePoint[]): Period[] {
  const out: Period[] = [];
  for (const p of points) {
    const prev = out.at(-1);
    if (prev && prev.priceBani === p.priceBani && prev.listPriceBani === p.listPriceBani) prev.to = p.day;
    else out.push({ from: p.day, to: p.day, priceBani: p.priceBani, listPriceBani: p.listPriceBani });
  }
  return out.reverse();
}

/** Alternativa accesibilă a graficului: aceleași date, ca tabel. */
export function ChartTable({ history, currency, range }: { history: PricePoint[]; currency: Currency; range: Range }) {
  const periods = useMemo(() => {
    const days = range === "all" ? history.length : Number(range);
    return toPeriods(history.slice(-days));
  }, [history, range]);

  return (
    <div className="max-h-[260px] overflow-y-auto rounded-md border border-line">
      <table className="w-full text-sm">
        <caption className="sr-only">Prețul pe perioade, cele mai recente primele</caption>
        <thead className="sticky top-0 bg-surface-2 text-left text-xs text-ink-2">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">Perioadă</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Preț</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Preț tăiat</th>
          </tr>
        </thead>
        <tbody>
          {periods.map((p) => (
            <tr key={p.from} className="border-t border-line">
              <td className="px-3 py-2 text-ink-2">
                {p.from === p.to ? formatDay(p.from) : `${formatDay(p.from)} – ${formatDay(p.to)}`}
              </td>
              <td className="px-3 py-2 text-right text-ink tabular-nums">
                {p.priceBani != null ? formatMoney(p.priceBani, currency) : "Fără stoc"}
              </td>
              <td className="px-3 py-2 text-right text-ink-2 tabular-nums">
                {p.listPriceBani != null ? formatMoney(p.listPriceBani, currency) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
