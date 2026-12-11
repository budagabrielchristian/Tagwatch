import { LIVE_STORES } from "@tagwatch/shared";
import { STORE_NAME } from "./StoreChip";

/** Numele magazinelor citite acum, în ordine alfabetică. Fără logo-uri: nu avem acordul magazinelor pentru mărcile lor. */
const NAMES = LIVE_STORES.map((s) => STORE_NAME[s]).sort((a, b) => a.localeCompare(b, "ro"));

/**
 * Banda cu magazine din josul paginii: numele trec încet de la stânga la dreapta, la nesfârșit.
 * Lista e de două ori în bandă, ca mutarea cu o jumătate să ajungă exact de unde a plecat.
 * Se oprește cât stă mouse-ul pe ea; cu „mișcare redusă” stă pe loc (regula din theme.css).
 */
export function StoreStrip() {
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {NAMES.map((name) => (
        <li key={name} className="px-6 text-[15px] font-medium tracking-[-0.01em] whitespace-nowrap text-ink-2">
          {name}
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-label={`Citim prețurile din ${NAMES.length} de magazine`} className="border-t border-line">
      <div className="mx-auto max-w-7xl px-4 pt-5 text-[13px] text-ink-2 sm:px-6">Citim prețurile din {NAMES.length} de magazine</div>
      <div className="store-strip relative overflow-hidden py-4">
        <div className="store-strip-track flex w-max">
          {row(false)}
          {row(true)}
        </div>
      </div>
    </section>
  );
}
