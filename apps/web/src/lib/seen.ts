import { useEffect, useState } from "react";

/**
 * Frequency of use: momentele bogate (dezvăluirea verdictului, desenarea graficului, stagger-ul listei)
 * rulează o singură dată. La vizitele următoare, interfața apare direct.
 *
 * Citirea se face la randare, iar marcarea într-un efect, ca dubla randare din StrictMode să nu strice nimic.
 */
const KEY = "tagwatch:seen";

function load(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

const persistent = load();
const session = new Set<string>();

function mark(key: string, persist: boolean) {
  session.add(key);
  if (!persist || persistent.has(key)) return;
  persistent.add(key);
  try {
    localStorage.setItem(KEY, JSON.stringify([...persistent].slice(-500)));
  } catch {
    /* fără stocare: animația se repetă la reîncărcare, nimic mai grav */
  }
}

/**
 * `true` doar prima oară când componenta cu cheia asta apare.
 * Cu `persist: false`, „prima oară” înseamnă prima oară în sesiunea curentă.
 */
export function useFirstTime(key: string | null, opts: { persist?: boolean } = {}): boolean {
  const persist = opts.persist ?? true;
  const [first] = useState(() => key != null && !session.has(key) && !(persist && persistent.has(key)));
  useEffect(() => {
    if (key != null) mark(key, persist);
  }, [key, persist]);
  return first;
}
