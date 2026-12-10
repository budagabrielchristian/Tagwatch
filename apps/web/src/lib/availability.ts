import { formatClock } from "./format";

/** Ce scriem când magazinul nu ne dă o informație (stocul la JYSK, prețul tăiat la Elefant). */
export const NO_DATA = "Nu există date";

/** Stocul, inclusiv când magazinul nu-l spune. */
export function stockText(inStock: boolean | null): string {
  if (inStock === null) return "stoc: nu există date";
  return inStock ? "în stoc" : "fără stoc";
}

/** Magazinul nu ne-a răspuns: scraper-ul reîncearcă singur peste 30 de minute. */
export function retryText(retryAt: string | null): string {
  return retryAt ? `magazinul nu răspunde, reîncercăm la ${formatClock(retryAt)}` : "magazinul nu răspunde, reîncercăm curând";
}

/** Ultimul preț cunoscut dintr-o serie zilnică (null = zi fără preț). */
export function lastKnown(series: (number | null)[]): number | null {
  for (let i = series.length - 1; i >= 0; i--) if (series[i] != null) return series[i]!;
  return null;
}
