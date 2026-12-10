import type { Currency } from "@tagwatch/shared";

const MINUS = "−";

const nf0 = new Intl.NumberFormat("ro-RO", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 299900 → „2.999 lei”, 129999 → „1.299,99 lei”, în EUR → „169,99 €”. */
export function formatMoney(bani: number, currency: Currency = "RON"): string {
  const value = bani / 100;
  const num = bani % 100 === 0 ? nf0.format(value) : nf2.format(value);
  return currency === "EUR" ? `${num} €` : `${num} lei`;
}

/** Doar numărul, pentru axe: 299900 → „2.999”. */
export function formatAxisMoney(bani: number): string {
  return nf0.format(Math.round(bani / 100));
}

/** 0.2 → „20%”; cu `signed`, „−20%” sau „+5%”. Folosește semnul minus tipografic. */
export function formatPct(fraction: number, opts: { signed?: boolean } = {}): string {
  const pct = Math.round(Math.abs(fraction) * 100);
  if (!opts.signed || pct === 0) return `${pct}%`;
  return `${fraction < 0 ? MINUS : "+"}${pct}%`;
}

/** Diferența procentuală de la `from` la `to`: 1000 → 800 dă −0.2. */
export function pctChange(from: number, to: number): number {
  return to / from - 1;
}

const dayFmt = new Intl.DateTimeFormat("ro-RO", { day: "numeric", month: "short", timeZone: "UTC" });
const dayFmtLong = new Intl.DateTimeFormat("ro-RO", {
  weekday: "short",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** „2025-11-12” → „12 nov.” */
export function formatDay(iso: string): string {
  return dayFmt.format(new Date(`${iso}T00:00:00Z`));
}

export function formatDayLong(iso: string): string {
  return dayFmtLong.format(new Date(`${iso}T00:00:00Z`));
}

const rtf = new Intl.RelativeTimeFormat("ro-RO", { numeric: "auto" });

/** „acum 5 minute”, „ieri”. */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const diffSec = (new Date(iso).getTime() - now.getTime()) / 1000;
  const abs = Math.abs(diffSec);
  if (abs < 45) return "chiar acum";
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}

export function pluralZile(n: number): string {
  if (n === 1) return "o zi";
  return n % 100 >= 20 || n % 100 === 0 ? `${n} de zile` : `${n} zile`;
}

const clockFmt = new Intl.DateTimeFormat("ro-RO", { hour: "2-digit", minute: "2-digit" });

/** Ora, ca „14:30”. */
export function formatClock(iso: string): string {
  return clockFmt.format(new Date(iso));
}
