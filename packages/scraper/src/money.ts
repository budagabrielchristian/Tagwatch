/**
 * Prețuri în bani (întregi), ca în restul aplicației: 1.039,00 lei → 103900.
 */

/** Un preț afișat în format românesc: „1.260,80 lei”, „969<sup>,99</sup>”, „27,61”. */
export function parseRoPrice(text: string): number | null {
  const clean = text
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|\s/g, "")
    .replace(/lei|ron/gi, "");
  const m = clean.match(/^(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?$/);
  if (!m) return null;
  const lei = Number(m[1]!.replace(/\./g, ""));
  const bani = Number((m[2] ?? "0").padEnd(2, "0"));
  return lei * 100 + bani;
}

/** Un preț din date structurate: 1039, "1039.00", "27.61". */
export function parseDecimalPrice(value: unknown): number | null {
  // `Number("")` e 0: un preț gol nu înseamnă „gratuit”.
  const n =
    typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value.trim()) : NaN;
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}
