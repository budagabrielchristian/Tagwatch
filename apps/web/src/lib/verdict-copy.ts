import type { Currency, Verdict, VerdictCode } from "@tagwatch/shared";
import {
  CircleCheck,
  CircleX,
  Hourglass,
  TrendingUp,
  TriangleExclamationPoint,
  type LucideIcon,
} from "lucide-react";
import { formatMoney, formatPct, pluralZile } from "./format";

interface VerdictMeta {
  label: string;
  icon: LucideIcon;
  /** Culoarea de status (doar pentru iconiță și punct, niciodată pentru text). */
  color: string;
}

export const VERDICT_META: Record<VerdictCode, VerdictMeta> = {
  REALA: { label: "Reducere reală", icon: CircleCheck, color: "var(--c-good)" },
  EXAGERATA: { label: "Reducere exagerată", icon: TriangleExclamationPoint, color: "var(--c-warn)" },
  UMFLATA: { label: "Reducere umflată", icon: TrendingUp, color: "var(--c-serious)" },
  FALSA: { label: "Reducere falsă", icon: CircleX, color: "var(--c-critical)" },
  DATE_INSUFICIENTE: { label: "Date insuficiente", icon: Hourglass, color: "var(--c-ink-2)" },
};

/** Fraza de explicație din cardul de verdict. */
export function explainVerdict(v: Verdict, currency: Currency): string {
  const adv = formatPct(-v.advertisedPct, { signed: true });
  const real = v.realPct == null ? "" : formatPct(-v.realPct, { signed: true });
  switch (v.code) {
    case "REALA":
      return `Prețul e cu ${formatPct(v.realPct ?? 0)} sub cel de acum 1–3 luni și sub minimul din cele 30 de zile dinaintea reducerii.`;
    case "UMFLATA":
      return `Prețul a fost crescut înainte de reducere. Magazinul anunță ${adv}, dar față de prețul de acum 1–3 luni diferența e ${real}.`;
    case "EXAGERATA":
      return `Reducerea există, dar e mai mică decât pare: anunțat ${adv}, real ${real}. ${
        v.listPriceSeenDays === 0
          ? "Prețul tăiat nu a fost niciodată prețul de vânzare în ultimele 90 de zile."
          : `Prețul tăiat a fost prețul de vânzare doar ${pluralZile(v.listPriceSeenDays)} din ultimele 90.`
      }`;
    case "FALSA":
      return v.min30Bani != null
        ? `Prețul nu e sub cel mai mic preț din cele 30 de zile dinaintea reducerii (${formatMoney(v.min30Bani, currency)}).`
        : "Prețul nu e sub cel mai mic preț din cele 30 de zile dinaintea reducerii.";
    case "DATE_INSUFICIENTE":
      return `Urmărim produsul de ${pluralZile(v.trackedDays)}. Avem nevoie de cel puțin 30 de zile de istoric înaintea reducerii ca s-o verificăm.`;
  }
}

/**
 * Prețul cu care comparăm prețul de acum, ca diferența afișată să nu contrazică verdictul.
 * Cu o reducere evaluată: prețul normal (altfel o reducere umflată ar apărea ca −19% în verde).
 * Fără: minimul din cele 30 de zile dinaintea reducerii, apoi minimul din ultimele 30 de zile.
 */
export function referencePrice(p: {
  min30Bani: number | null;
  verdict: Verdict | null;
}): { bani: number; short: string; long: string } | null {
  const v = p.verdict;
  if (v?.normalBani != null) return { bani: v.normalBani, short: "vs. normal", long: "față de prețul normal" };
  if (v?.min30Bani != null) {
    return { bani: v.min30Bani, short: "vs. min. 30z", long: "față de minimul din cele 30 de zile dinaintea reducerii" };
  }
  if (p.min30Bani != null) {
    return { bani: p.min30Bani, short: "vs. min. 30z", long: "față de minimul din ultimele 30 de zile" };
  }
  return null;
}
