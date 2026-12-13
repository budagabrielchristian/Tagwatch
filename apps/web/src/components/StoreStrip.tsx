import { LIVE_STORES } from "@tagwatch/shared";
import { STORE_NAME } from "./StoreChip";

/** Numele magazinelor citite acum, în ordine alfabetică. Fără logo-uri: nu avem acordul magazinelor pentru mărcile lor. */
const NAMES = LIVE_STORES.map((s) => STORE_NAME[s]).sort((a, b) => a.localeCompare(b, "ro"));

/** Lista magazinelor din josul paginii, pe rânduri, fără mișcare. */
export function StoreStrip() {
  return (
    <section aria-labelledby="store-strip-heading" className="border-t border-line">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 sm:px-6">
        <h2 id="store-strip-heading" className="font-sans text-meta text-ink-2">
          Citim prețurile din {NAMES.length} de magazine
        </h2>
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          {NAMES.map((name) => (
            <li key={name} className="whitespace-nowrap text-body text-ink-2">
              {name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
