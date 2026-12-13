/**
 * Mărimea scrisă în numele unui produs. Elefant, Forit și Ozone vând fiecare mărime ca produs separat („… marime 38 eu”,
 * „… negru 425”); după ce scoatem mărimea, același pantof are același nume și apare o singură dată în căutare.
 */
import type { StoreCode } from "./schemas";

export interface TitleSize {
  /** Numele fără mărime, același la toate mărimile produsului. */
  base: string;
  /** Mărimile din nume: una singură, sau toate dintr-un interval („36 41” la Carrefour). */
  sizes: string[];
  /** Produsul se vinde în mai multe mărimi pe aceeași pagină, deci nu e o mărime anume. */
  range: boolean;
}

/** Literele fără diacritice, fiecare pe locul ei, ca pozițiile să se potrivească și în numele original. */
const foldChars = (s: string) =>
  [...s]
    .map((c) => {
      const f = c.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
      return f.length === c.length ? f : c;
    })
    .join("");

const LETTERS = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL", "5XL", "6XL"];
const LETTER = "(?:x{0,3}s|m|x{0,3}l|[2-6]xl)";
const letter = (s: string) => {
  const up = s.toUpperCase();
  return up === "XXXL" ? "3XL" : up === "2XL" ? "XXL" : up;
};

const NUM = "\\d{1,2}(?:[ .,]5(?![\\d]))?";
const UNIT = "(eu|uk|us)";
const COLOR =
  "(?:alb[aie]?|albe|negr[ue]|neagra|negri|gri|ros(?:u|ie|ii)|roz|bej|maro|verde|verzi|albastr[ua]|albastri|mov|galben[ai]?|portocaliu|argintiu|auriu|crem|multicolor[ae]?)";

/** Numărul de după numele unei serii de pantofi e modelul, nu mărimea: „Gel Nimbus 28”, „Pegasus 41”. */
const SERIES =
  /(?:^| )(?:model|balance|nb|max|nimbus|kayano|cumulus|pegasus|vomero|structure|guide|ride|triumph|hurricane|kinvara|peregrine|glycerin|ghost|adrenaline|clifton|bondi|sonoma|cloud\w*|tri|jordan|air|retro|v|type|seria|gt|us|uk)$/;

/** „37 5”, „37,5” sau „375” (Forit) → „37.5”. */
const half = (s: string) => s.replace(/^(\d{1,2})[ ,.]5$/, "$1.5").replace(/^(\d{2})5$/, "$1.5");
const whole = (from: string, to: string) => {
  const [a, b] = [Number(from), Number(to)];
  return Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
};
const shoeSize = (n: number) => n >= 15 && n <= 50;
const isRange = (a: string, b: string) => shoeSize(Number(a)) && shoeSize(Number(b)) && Number(a) < Number(b) && Number(b) - Number(a) <= 18;

/** Magazinele care pun mărimea la sfârșitul numelui fără cuvântul „mărime”. */
const BARE: ReadonlySet<StoreCode> = new Set<StoreCode>(["forit", "elefant"]);

/** Mărimea din nume, după tipul produsului (`kindOf`); null când numele n-o spune. */
export function sizeInTitle(title: string, kind: string | null, store?: StoreCode): TitleSize | null {
  const f = foldChars(title);
  const cut = (m: RegExpExecArray | RegExpMatchArray, sizes: string[], range = false): TitleSize => {
    const at = m.index!;
    const base = `${title.slice(0, at)} ${title.slice(at + m[0].length)}`.replace(/\s+/g, " ").replace(/ ([,;)])/g, "$1").replace(/[\s,;·-]+$/, "").trim();
    return { base, sizes, range };
  };
  const shoes = kind === "Încălțăminte";
  let m: RegExpMatchArray | null;

  // „mărimea 38”, „marime 37 5 eu”, „mărimi 35-42”, „marime M”.
  m = f.match(new RegExp(`\\bmarim(?:e|ea|i|ile)\\b[ :]*(\\d{2}) ?[-–/ ] ?(\\d{2})\\b`));
  if (m && isRange(m[1]!, m[2]!)) return cut(m, whole(m[1]!, m[2]!), true);
  m = f.match(new RegExp(`\\b(?:marim(?:e|ea|i)|mar\\.?)[ :]+(\\d{2}5|${NUM})(?: ?${UNIT})?\\b`));
  if (m) return cut(m, [sizeLabel(m[1]!, m[2])]);
  m = f.match(new RegExp(`\\bmarim(?:e|ea|i)[ :]+(${LETTER})\\b`));
  if (m) return cut(m, [letter(m[1]!)]);

  if (kind === "Haine") {
    m = f.match(new RegExp(` (${LETTER})[ -](${LETTER})$`));
    const [a, b] = m ? [LETTERS.indexOf(letter(m[1]!)), LETTERS.indexOf(letter(m[2]!))] : [-1, -1];
    return m && a >= 0 && b > a ? cut(m, LETTERS.slice(a, b + 1), true) : null;
  }
  if (!shoes) return null;

  // „eu 36”, „us 4 5”, „9 5 uk”.
  m = f.match(new RegExp(`\\b${UNIT} (${NUM})\\b`));
  if (m) return cut(m, [sizeLabel(m[2]!, m[1])]);
  m = f.match(new RegExp(`\\b(${NUM}) ${UNIT}\\b`));
  if (m) return cut(m, [sizeLabel(m[1]!, m[2])]);

  // La sfârșit: „36 41” (toate mărimile pe o pagină), „44 2 3 negru” (44⅔), „42”, „425” (42,5).
  m = f.match(/ (\d{2})[ -](\d{2})$/);
  if (m && isRange(m[1]!, m[2]!)) return cut(m, whole(m[1]!, m[2]!), true);
  if (store && !BARE.has(store)) return null;
  const end = `(?=(?: ${COLOR})*$)`;
  m = f.match(new RegExp(` (\\d{2}) ([12]) 3${end}`));
  if (m && shoeSize(Number(m[1]))) return cut(m, [`${m[1]} ${m[2]}/3`]);
  m = f.match(new RegExp(` (\\d{2})([ .,]?5)?${end}`));
  // La Forit ultimul număr e mereu mărimea, chiar după o culoare ca „ghost”.
  if (m && shoeSize(Number(m[1])) && (store === "forit" || !SERIES.test(f.slice(0, m.index)))) return cut(m, [m[2] ? `${m[1]}.5` : m[1]!]);
  return null;
}

/** „37 5” + „eu” → „37.5”; mărimile britanice și americane își păstrează unitatea: „6 UK”. */
export function sizeLabel(value: string, unit?: string): string {
  const n = half(value.trim());
  return unit && unit !== "eu" ? `${n} ${unit.toUpperCase()}` : n;
}

/** Ordinea mărimilor: cele europene după număr, apoi cele UK și US, apoi literele de la mic la mare. */
export function compareSizes(a: string, b: string): number {
  const rank = (s: string): [number, number] => {
    const l = LETTERS.indexOf(s);
    if (l >= 0) return [3, l];
    const n = parseFloat(s) + (s.includes("1/3") ? 1 / 3 : s.includes("2/3") ? 2 / 3 : 0);
    return [s.endsWith("UK") ? 1 : s.endsWith("US") ? 2 : 0, Number.isNaN(n) ? 999 : n];
  };
  const [ga, na] = rank(a);
  const [gb, nb] = rank(b);
  return ga - gb || na - nb || a.localeCompare(b);
}

/** Mărimea cerută într-o căutare. */
export interface QuerySize {
  label: string;
  /**
   * Scrisă cu „mărimea” sau ca o mărime de adult lângă „pantofi”: produsele cu mărimi necunoscute rămân, mai jos.
   * Altfel („nike 42”, „nimbus 26”) numărul poate fi și modelul, deci trebuie să apară în nume sau printre mărimi.
   */
  sure: boolean;
}

/** Scoate mărimea din textul căutat: „pantofi nike marimea 42”, „ghete 38,5”, „tricou mărimea M”. */
export function sizeInQuery(q: string, shoes: boolean, fashionBrand: boolean): { rest: string; size: QuerySize | null } {
  const f = foldChars(q).replace(/\s+/g, " ").trim();
  const without = (m: RegExpMatchArray) => `${f.slice(0, m.index)} ${f.slice(m.index! + m[0].length)}`.trim();
  let m = f.match(new RegExp(`\\b(?:marim(?:e|ea|i)|mar|nr|numar(?:ul)?|size)[ .:]+(${NUM}|${LETTER})(?: ?${UNIT})?(?= |$)`));
  // „nr 5” singur poate fi și altceva (Chanel nr 5): fără „mărime” cerem un cuvânt de încălțăminte.
  if (m && (shoes || /^(marim|size)/.test(m[0]))) {
    const v = m[1]!;
    return { rest: without(m), size: { label: /\d(?!xl)/.test(v) ? sizeLabel(v, m[2]) : letter(v), sure: true } };
  }
  if (!shoes && !fashionBrand) return { rest: f, size: null };
  m = f.match(new RegExp(`(?:^| )(?:${UNIT} )?(\\d{1,2}(?:[ .,]5)?)(?: ?${UNIT})?$`));
  if (!m) return { rest: f, size: null };
  const unit = m[1] ?? m[3];
  const n = parseFloat(half(m[2]!));
  if (unit) return { rest: without(m), size: { label: sizeLabel(m[2]!, unit), sure: true } };
  if (!shoeSize(n)) return { rest: f, size: null };
  return { rest: without(m), size: { label: half(m[2]!), sure: shoes && n >= 35 && !SERIES.test(f.slice(0, m.index)) } };
}
