/** Ziua de azi în România („2026-12-10”): prețurile se notează pe zile calendaristice locale. */
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest", year: "numeric", month: "2-digit", day: "2-digit" });

export function todayRo(now: Date = new Date()): string {
  return dayFmt.format(now);
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
