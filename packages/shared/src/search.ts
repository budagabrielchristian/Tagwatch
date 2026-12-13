/**
 * Căutarea „deșteaptă”: sinonime (și din engleză), tipul produsului ghicit din nume, marca, ordinea rezultatelor
 * și potrivirea aceluiași model la alte magazine. Totul pe text, fără să citim prețuri.
 */

/** Litere mici, fără diacritice. */
export const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

/** Cuvintele unui text, fără diacritice: „Căști (PS5)” → „casti”, „ps5”. */
export const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);

/**
 * Tipurile de produse și cuvintele după care le recunoaștem (în română și în engleză). Cuvintele sunt începuturi:
 * „pantof” prinde și „pantofi”. Ordinea contează: accesoriile primele, ca „Husă iPhone” să nu fie telefon.
 */
export const KINDS: { kind: string; words: string[]; generic?: string[] }[] = [
  {
    kind: "Accesorii",
    words: [
      "husa", "huse", "hus", "case", "cover", "carcasa", "folie", "folii", "glass", "flexibleglass", "sticla",
      "protectie", "cablu", "cabluri", "cable", "incarcator", "charger", "adaptor", "adapter", "suport", "holder",
      "curea", "band", "strap", "stylus", "toc", "hardglass", "tempered", "protector", "sleeve", "topload", "geant",
      "rucsac", "backpack", "bag",
    ],
  },
  { kind: "Telefoane", words: ["telefon", "smartphone", "phone", "mobil$"], generic: ["telefon", "smartphone", "phone", "mobil$"] },
  {
    kind: "Încălțăminte",
    words: [
      "incaltaminte", "pantof", "adidas", "sneaker", "shoe", "ghete", "gheata", "cizm", "sandal", "papuc",
      "bocanc", "espadril", "mocasin", "balerin", "tenisi$", "slapi", "boots", "trainers", "footwear",
    ],
    generic: ["incaltaminte", "shoe", "sneaker", "trainers", "footwear", "adidas"],
  },
  {
    kind: "Haine",
    words: [
      "tricou", "bluz", "hanorac", "geac", "jachet", "pantalon", "blugi", "rochi", "fust", "camas", "palton",
      "vesta", "sosete", "colanti", "trening", "shirt", "tshirt", "hoodie", "jacket", "pants", "jeans", "dress",
      "haine", "clothes", "imbracaminte",
    ],
    generic: ["haine", "clothes", "imbracaminte"],
  },
  { kind: "Laptopuri", words: ["laptop", "notebook", "ultrabook", "macbook"], generic: ["laptop", "notebook"] },
  { kind: "Tablete", words: ["tablet", "ipad"], generic: ["tablet"] },
  { kind: "Televizoare", words: ["televizor", "tv$", "television"], generic: ["televizor", "tv$", "television"] },
  {
    kind: "Audio",
    words: ["casti", "casca", "headphone", "headset", "earbud", "earphone", "boxa", "boxe", "speaker", "soundbar"],
  },
  { kind: "Ceasuri", words: ["ceas", "smartwatch", "watch"], generic: ["ceas", "watch"] },
  {
    kind: "Electrocasnice",
    words: [
      "aspirator", "frigider", "congelator", "cuptor", "microunde", "espressor", "cafetier", "blender", "mixer",
      "fierbator", "prajitor", "friteuz", "airfryer", "uscator", "masina de spalat", "vacuum", "fridge",
      "electrocasnic", "appliance",
    ],
    generic: ["electrocasnic", "appliance"],
  },
  {
    kind: "Mobilă",
    words: [
      "mobila", "mobilier", "canapea", "canapele", "fotoli", "masa$", "mese$", "scaun", "dulap", "pat$", "comoda",
      "birou", "raft",
      "bibliotec", "noptier", "sofa", "chair", "table", "desk", "wardrobe", "furniture",
    ],
    generic: ["mobila", "mobilier", "furniture"],
  },
  { kind: "Cărți", words: ["carte", "carti", "roman", "book"], generic: ["carte", "carti", "book"] },
  { kind: "Jucării", words: ["jucari", "papusa", "puzzle", "toy"], generic: ["jucari", "toy"] },
  {
    kind: "Cosmetice",
    words: ["parfum", "perfume", "crema", "sampon", "ruj", "deodorant", "fond de ten", "lotiune", "cosmetic"],
    generic: ["cosmetic"],
  },
];

/** Cuvinte din engleză (și variante) pe care magazinele românești le scriu altfel. */
const TRANSLATE: Record<string, string[]> = {
  black: ["negru", "neagra", "black"],
  white: ["alb", "white"],
  red: ["rosu", "rosie", "red"],
  blue: ["albastru", "albastra", "blue"],
  green: ["verde", "green"],
  pink: ["roz", "pink"],
  grey: ["gri", "grey", "gray"],
  gray: ["gri", "grey", "gray"],
  men: ["barbati", "men"],
  mens: ["barbati", "men"],
  women: ["femei", "dama", "women"],
  womens: ["femei", "dama", "women"],
  kids: ["copii", "kids"],
  wireless: ["wireless", "fara fir", "bluetooth"],
  bag: ["geant", "rucsac", "bag"],
  backpack: ["rucsac", "backpack"],
  sport: ["sport"],
  sofa: ["canapea", "canapele", "sofa"],
  couch: ["canapea", "canapele", "sofa"],
  chair: ["scaun", "chair"],
  armchair: ["fotoli", "armchair"],
  table: ["masa", "mese", "table"],
  desk: ["birou", "desk"],
  bed: ["pat", "bed"],
  wardrobe: ["dulap", "wardrobe"],
  headphones: ["casti", "headphone"],
  headphone: ["casti", "headphone"],
  earbuds: ["casti", "earbud"],
  speaker: ["boxa", "boxe", "speaker"],
  tablet: ["tablet", "ipad"],
  watch: ["ceas", "watch"],
  book: ["carte", "carti", "book"],
  toy: ["jucari", "toy"],
  dress: ["rochi", "dress"],
  jacket: ["geac", "jachet", "jacket"],
  jeans: ["blugi", "jeans"],
  pants: ["pantalon", "pants"],
  tshirt: ["tricou", "tshirt"],
  hoodie: ["hanorac", "hoodie"],
  fridge: ["frigider", "fridge"],
  vacuum: ["aspirator", "vacuum"],
  boots: ["ghete", "gheata", "cizm", "bocanc", "boots"],
  sandals: ["sandal"],
  slippers: ["papuc", "slapi"],
  perfume: ["parfum", "perfume"],
};

/** Terminațiile de plural și articol, ca „telefoane”, „laptopuri” și „canapele” să găsească „telefon”, „laptop”, „canapea”. */
const ENDINGS = ["urilor", "urile", "ilor", "oane", "uri", "ele", "ile", "ii", "ul", "le", "e", "i", "a"];

/** Rădăcina unui cuvânt: fără terminația de plural, dacă rămân măcar 4 litere. Cifrele rămân neatinse. */
export function stem(word: string): string {
  if (/\d/.test(word)) return word;
  for (const end of ENDINGS) {
    if (word.endsWith(end) && word.length - end.length >= 4) return word.slice(0, -end.length);
  }
  return word;
}

/**
 * Se potrivește un cuvânt cu o cheie de tip? Cheile cu „$” la final cer cuvântul întreg („pat$” nu prinde „patrat”),
 * celelalte sunt începuturi. Cheile cu spațiu (mai multe cuvinte) se caută separat, în tot numele.
 */
function keyMatches(word: string, key: string): boolean {
  if (key.includes(" ")) return false;
  return key.endsWith("$") ? word === key.slice(0, -1) : word.startsWith(key);
}

const isAccessory = (word: string) => word.endsWith("glass") || KINDS[0]!.words.some((k) => keyMatches(word, k));

/** Tipul unui produs după nume (primele cuvinte), sau null când nu-l recunoaștem. */
export function kindOf(title: string): string | null {
  const w = words(title);
  const head = w.slice(0, 4);
  // Accesoriile se anunță în primele cuvinte („Husă…”, „Clear case…”, „Lenovo 15.6 inch laptop sleeve”).
  if (w.slice(0, 6).some(isAccessory)) return "Accesorii";
  if (looksLikePhone(w)) return "Telefoane";
  for (const { kind, words: keys } of KINDS.slice(1)) {
    if (head.some((x) => keys.some((k) => keyMatches(x, k)))) return kind;
  }
  const text = ` ${w.join(" ")} `;
  for (const { kind, words: keys } of KINDS.slice(1)) {
    if (keys.some((k) => k.includes(" ") && text.includes(` ${k}`))) return kind;
  }
  return null;
}

const PHONE_LINE = /^(galaxy|iphone|redmi|poco|pixel|xperia|nothing)$/;
const PHONE_BRAND = /^(samsung|apple|xiaomi|motorola|oppo|realme|honor|huawei|oneplus|nokia|vivo|google)$/;
const STORAGE = /^(\d+(gb|tb)|64|128|256|512|1tb)$/;

/** Un telefon fără cuvântul „telefon” în nume: „Samsung S25 Ultra 5G 12 256” sau „Apple iPhone 16 128GB”. */
function looksLikePhone(w: string[]): boolean {
  const line = w.some((x) => PHONE_LINE.test(x));
  const brand = w.slice(0, 2).some((x) => PHONE_BRAND.test(x));
  const model = w.some((x) => /^[a-z]{0,2}\d{1,3}[a-z]?$/.test(x) && !STORAGE.test(x));
  return (line || brand) && model && w.some((x) => STORAGE.test(x));
}

/** Mărcile pe care le recunoaștem în nume, pentru filtrul „Marcă”. */
const BRANDS = new Set(
  `samsung apple xiaomi motorola oppo realme honor huawei oneplus nokia google sony lg philips panasonic tcl hisense
  lenovo asus acer hp dell msi microsoft logitech razer jbl bose sennheiser marshall beats anker baseus ugreen
  nike adidas puma reebok skechers converse vans fila asics newbalance kappa geox ecco clarks timberland
  lego hasbro mattel playmobil bosch makita dewalt stanley karcher dyson rowenta tefal braun gorenje whirlpool
  beko arctic electrolux delonghi krups nespresso philips garmin fitbit amazfit casio fossil guess tommy hilfiger
  levis zara calvin klein michael kors swarovski pandora ikea nintendo playstation xbox canon nikon fujifilm gopro
  dji instax thule samsonite insta360 str8`.split(/\s+/).filter(Boolean),
);

const BRAND_NAMES: Record<string, string> = { hp: "HP", lg: "LG", jbl: "JBL", msi: "MSI", tcl: "TCL", dji: "DJI" };

/** Marca produsului, când o recunoaștem în nume („Pantofi sport Nike Air” → „Nike”). */
export function brandOf(title: string): string | null {
  const b = words(title).find((w) => BRANDS.has(w));
  if (!b) return null;
  return BRAND_NAMES[b] ?? b[0]!.toUpperCase() + b.slice(1);
}

/** Un termen al căutării: ce variante caută și dacă e obligatoriu. */
export interface QueryTerm {
  word: string;
  /** Începuturi de cuvânt căutate (oricare ajunge); cu „$” la final, cuvântul întreg. */
  alts: string[];
  /** Un cuvânt de tip („telefon”, „shoes”): ajută ordinea, dar nu e obligatoriu în nume. */
  kind: string | null;
}

export interface ParsedQuery {
  terms: QueryTerm[];
  /** Termenii care trebuie să apară în nume (unul dintre variante). */
  required: QueryTerm[];
  /** Cere anume produse recondiționate/folosite („iphone recondiționat”, „sh”) sau resigilate; null = oricare. */
  condition: "refurbished" | "open_box" | null;
  /** Căutarea e chiar despre accesorii („husă s25”), deci nu le trimitem la coadă. */
  accessories: boolean;
}

/** Desface textul căutat în termeni, cu sinonime și rădăcini. */
export function parseQuery(q: string): ParsedQuery {
  const { rest, condition } = conditionInQuery(words(q));
  const terms: QueryTerm[] = [];
  for (const w of rest.slice(0, 8)) {
    if (w.length < 2 && !/\d/.test(w)) continue;
    // Un cuvânt general de tip („telefon”, „shoes”, „mobilă”) caută tot tipul; unul anume („canapele”, „căști”)
    // rămâne obligatoriu, cu rădăcina și traducerea lui.
    const st = stem(w);
    const generic = (key: string) => keyMatches(w, key) || (st.length >= 4 && !/[ $]/.test(key) && key.startsWith(st));
    const entry = KINDS.find((k) => k.generic?.some(generic));
    const kind = entry?.kind ?? null;
    const alts = new Set<string>([st]);
    for (const t of TRANSLATE[w] ?? []) alts.add(t);
    if (entry) for (const key of entry.words) if (!key.includes(" ")) alts.add(key);
    terms.push({ word: w, alts: [...alts], kind });
  }
  const accessories = terms.some((t) => isAccessory(t.word) || isAccessory(stem(t.word)));
  // Cuvintele generale de tip sunt obligatorii doar când nu e nimic altceva („telefoane”, „shoes”).
  const plain = terms.filter((t) => !t.kind);
  const required = plain.length ? plain : terms;
  return { terms, required, condition, accessories };
}

/** Scoate din căutare cuvintele despre stare: ele aleg produsele după stare, nu după nume. */
function conditionInQuery(all: string[]): { rest: string[]; condition: ParsedQuery["condition"] } {
  const openBox = (w: string) => /^resigilat[aei]?$/.test(w);
  const refurbished = (w: string) => /^(reconditionat[aei]?|refurbished)$/.test(w);
  if (all.some(openBox)) return { rest: all.filter((w) => !openBox(w)), condition: "open_box" };
  if (all.some(refurbished)) return { rest: all.filter((w) => !refurbished(w)), condition: "refurbished" };
  // „Second hand” și „sh” doar lângă un dispozitiv („iphone sh”): altfel pot fi dintr-un titlu de carte.
  const used = (w: string, i: number) =>
    w === "sh" || w === "secondhand" || (w === "second" && all[i + 1] === "hand") || (w === "hand" && all[i - 1] === "second");
  const rest = all.filter((w, i) => !used(w, i));
  const device = rest.some((w) => PHONE_LINE.test(w) || PHONE_BRAND.test(w)) || ["Telefoane", "Laptopuri", "Tablete", "Ceasuri"].includes(kindOf(rest.join(" ")) ?? "");
  return rest.length < all.length && device ? { rest, condition: "refurbished" } : { rest: all, condition: null };
}

/**
 * Cât de bine se potrivește un nume cu căutarea; mai mare e mai bun, 0 = nu se potrivește.
 * Cuvintele întregi bat începuturile („nike” înaintea lui „nikel”), tipul cerut urcă, accesoriile coboară.
 */
export function scoreTitle(title: string, q: ParsedQuery): number {
  const w = words(title);
  if (!w.length) return 0;
  const kind = kindOf(title);
  let score = 0;
  for (const t of q.terms) {
    const exact = w.some((x) => x === t.word || t.alts.some((a) => x === a.replace("$", "")));
    const prefix = exact || w.some((x) => t.alts.some((a) => keyMatches(x, a)));
    if (t.kind) {
      if (kind === t.kind) score += 12;
      else if (prefix) score += 6;
      else if (q.required.includes(t)) return 0;
      continue;
    }
    if (!prefix) return 0;
    // Modelele și cifrele: „16” nu e „160”, „s25” nu e „s250”.
    score += exact ? 10 : /\d/.test(t.word) ? 1 : 5;
  }
  if (kind === "Accesorii" && !q.accessories) score -= 15;
  // Marca sau modelul la începutul numelui: „Samsung S25…”, nu „Husă pentru Samsung S25”.
  const first = q.terms.find((t) => !t.kind);
  if (first && w.slice(0, 2).some((x) => x === first.word || first.alts.some((a) => keyMatches(x, a)))) score += 3;
  return score - title.length / 40;
}

// ——— Același produs la alte magazine ———

/** Variantele unui model, care fac din el alt produs: „S25” ≠ „S25 Ultra” ≠ „S25 FE”, „EOS R6” ≠ „EOS R6 Mark II”; nici pachetul nu e produsul singur. */
const VARIANTS = new Set(["ultra", "plus", "pro", "max", "fe", "edge", "mini", "lite", "air", "neo", "slim", "se", "ii", "iii", "iv", "pachet", "bundle"]);
/** La cartușe și tonere, culoarea e alt produs („EXV28 yellow” ≠ „EXV28 magenta”); la telefoane, nu. */
const INKS = new Set(["yellow", "magenta", "cyan"]);
/** Cuvinte care nu deosebesc modelele (rețea, SIM, culori scurtate). */
const NOISE = /^(5g|4g|lte|ds|dual|sim|nfc|wifi|esim|telefon|mobil|smartphone|de|cu|si|pentru|ca|nou)$/;
/** După aceste cuvinte, un număr scurt numește modelul: „iPhone 16”, „Redmi Note 13”, „Watch 6”. */
const NUMBERED_LINE = /^(galaxy|iphone|redmi|poco|pixel|xperia|nothing|note|reno|nord|mate|moto|fold|flip|watch|series|ipad)$/;
/** Mărci care își numesc telefoanele doar cu un număr: „Xiaomi 14T”, „OnePlus 13”. */
const NUMBERED_BRAND = /^(xiaomi|oneplus|honor)$/;
/** Unități scrise separat de număr: „100 ml”, „0.02 ct”. */
const UNIT = /^(ml|cl|l|litri|g|gr|kg|mg|mcg|iu|ui|cm|mm|m|ct|k|kt|w|kw|v|ah|mah|hz|inch|buc|bucati|piese|capsule|tablete|tb|gb)$/;
/** O măsură lipită, nu un model: „100ml”, „02ct”, „18v”, „88t”, „200x220”, „65r15”, „2in1”. */
const MEASURE = /^(\d+[a-z]{1,3}|\d+x\d+(x\d+)?[a-z]{0,2}|\d{2,3}z?r\d{2}c?|\d+in\d+)$/;
/** Cantitățile care fac din același nume alt produs (parfum de 50 ml sau de 100 ml, anvelopă pe 15 sau pe 16). */
const AMOUNT = /^(\d+)(ml|g|gr|kg)$/;
const TYRE = /^\d{2,3}z?r\d{2}c?$/;

export interface ModelKey {
  brand: string | null;
  /** Cuvintele cu cifre care numesc modelul („s25”, „16”, „wh1000xm5”), fără memorie, rețea, măsuri și cantități. */
  model: string[];
  variants: string[];
  /** Memoria, în GB, când o scrie numele. */
  storageGb: number | null;
  /** Cantitatea sau mărimea anvelopei, când o scrie numele. */
  amounts: string[];
  kind: string | null;
  /** Cuvintele fără cifre, pentru modelele cu nume scurt („m6”), care nu ajung singure. */
  text: string[];
}

export function modelKey(title: string): ModelKey {
  const w = words(title).filter((x) => !NOISE.test(x));
  const kind = kindOf(title);
  let storageGb: number | null = null;
  const model: string[] = [];
  const amounts: string[] = [];
  for (let i = 0; i < w.length; i++) {
    const x = w[i]!;
    const next = w[i + 1] ?? "";
    const gb = x.match(/^(\d+)(gb|tb)$/) ?? (next === "gb" || next === "tb" ? [x, x, next] : null);
    if (gb && /^\d+$/.test(gb[1]!)) {
      const n = Number(gb[1]) * (gb[2] === "tb" ? 1024 : 1);
      // Memoria internă e cea mai mare cifră în GB (RAM-ul e mai mic).
      if (n >= 32) storageGb = Math.max(storageGb ?? 0, n);
      continue;
    }
    const amount = (/^\d+$/.test(x) ? x + next : x).match(AMOUNT);
    if (amount) amounts.push(amount[1]! + amount[2]!.replace("gr", "g"));
    if (TYRE.test(x)) amounts.push(`${/^\d{3}$/.test(w[i - 1] ?? "") ? w[i - 1] : ""}/${x}`);
    if (amount || TYRE.test(x)) continue;
    if (/^(64|128|256|512)$/.test(x) && !UNIT.test(next)) {
      storageGb = Math.max(storageGb ?? 0, Number(x));
      continue;
    }
    if (!/\d/.test(x) || BRANDS.has(x)) continue;
    const prev = w[i - 1] ?? "";
    const numbered = NUMBERED_LINE.test(prev) || (kind === "Telefoane" && NUMBERED_BRAND.test(prev));
    if (numbered && /^\d{1,2}[a-z]?$/.test(x)) model.push(x);
    // Un număr simplu e mărime, cantitate sau an („500”, „2025”); doar cele lungi sunt coduri („LEGO 75192”).
    else if (/^\d+$/.test(x) ? x.length >= 5 && !UNIT.test(next) : !MEASURE.test(x)) model.push(x);
  }
  const all = words(title);
  return {
    brand: all.find((x) => BRANDS.has(x)) ?? null,
    model: [...new Set(model)],
    variants: [...new Set(w.filter((x) => VARIANTS.has(x) || (kind !== "Telefoane" && INKS.has(x))))].sort(),
    storageGb,
    amounts,
    kind,
    text: [...new Set(all.filter((x) => x.length > 2 && !/\d/.test(x) && !NOISE.test(x)))],
  };
}

/** Un cod destul de lung ca să fie doar al unui produs: „wh1000xm5”, „bx500”, nu „m6” sau „d3”. */
const isCode = (m: string) => m.length >= 5 && /[a-z]/.test(m) && (m.match(/\d/g)?.length ?? 0) >= 3;

/**
 * Cât de sigur e că două nume sunt același model (0 = nu sunt). Cere aceeași marcă (când amândouă o au),
 * aceleași cuvinte de model și variante, aceeași memorie și cantitate (când amândouă le scriu) și același tip.
 * Un model scurt („s7” e și aspirator, și lentilă) cere în plus marca și tipul, sau restul numelui asemănător.
 */
export function sameModelScore(a: ModelKey, b: ModelKey): number {
  if (!a.model.length || !b.model.length) return 0;
  if (a.brand && b.brand && a.brand !== b.brand) return 0;
  if (a.variants.join() !== b.variants.join()) return 0;
  if ((a.kind === "Accesorii") !== (b.kind === "Accesorii")) return 0;
  if (a.kind && b.kind && a.kind !== b.kind) return 0;
  if (a.storageGb && b.storageGb && a.storageGb !== b.storageGb) return 0;
  if (a.amounts.length && b.amounts.length && !a.amounts.some((x) => b.amounts.includes(x))) return 0;
  // Modelul primului (cel deschis) trebuie să apară întreg în al doilea.
  const bm = new Set(b.model);
  if (!a.model.every((m) => bm.has(m))) return 0;
  if (!a.model.some(isCode)) {
    if (!a.brand || a.brand !== b.brand) return 0;
    const shared = a.text.filter((x) => b.text.includes(x)).length;
    const alike = shared / Math.max(1, Math.min(a.text.length, b.text.length));
    // Fără tip recunoscut, sau la accesorii („încărcător” și „folie” au același tip), hotărăsc celelalte cuvinte.
    const sameKind = a.kind && a.kind === b.kind && a.kind !== "Accesorii";
    if (!sameKind && (shared < 2 || alike < 0.6)) return 0;
  }
  let score = 10;
  if (a.brand && a.brand === b.brand) score += 3;
  if (a.storageGb && a.storageGb === b.storageGb) score += 3;
  score -= b.model.length - a.model.length;
  return score;
}
