/**
 * Numele făcute din link la magazinele care pierd litere. Ozone scoate din link orice literă cu diacritice
 * („încălțăminte” → `nc-l-minte`), Carrefour doar pe ș și ț („bărbați” → `barba-i`). Le punem la loc dintr-o listă de
 * cuvinte des întâlnite, ca produsele să fie găsite și recunoscute; un cuvânt din afara listei rămâne cum e.
 */
import type { StoreCode } from "./schemas";

const WORDS = `
  încălțăminte bărbați bărbat bărbătesc bărbătească bărbătești băieți băiat damă fetiță fetițe bebeluș bebeluși copilași
  mărime mărimea mărimi teniși șlapi șosete cămașă cămăși rochiță rochițe bluză geacă jachetă vestă fustă pălărie
  șapcă căciulă căciuliță mănuși eșarfă curea colanți scurți mânecă mâneci înaltă înalți cizmulițe ghetuțe botoșei botoși
  șireturi drumeție plajă vară iarnă primăvară toamnă protecție ploaie călătorie alergări
  roșu roșie roșii neagră argintiu cărămiziu
  jucărie jucării mașină mașini mașinuță mașinuțe păpușă păpuși figurină colecție acțiune pluș cățeluș cățel câine câini
  pisică căsuță bucătărie bucăți grădină grădiniță cărucior cărucioare pătuț pătură păturică înălțător scăunel
  căști fără încărcător încărcare uscător fierbător răcire căldură prăjitor curățare șurubelniță mașinii tăiere
  păr părului săpun față mână mâini dinți buză periuță îngrijire hidratantă sănătate frumusețe
  carte cărți hârtie călimară învață învățare creație pictură împletire înotător înot
  sticlă apă sport cană tavă farfurie lingură cuțit cuțite crăciun paște petrecere decorațiune decorațiuni perdea
  lână bumbac piele căpșuni căpșună pădure urși ursuleț rățușcă fluturași stăpânul două șase șapte nouă
  mâncare păsări pești rândunică rânduri geantă săculeț roată față mărgele brățară brățări cercei lănțișor
  soluție loțiune spumă cremă vopsea frecvență rezistență greutăți bicicletă trotinetă biciclete antrenament
  anotimpuri siluetă țesătură fermoar căptușeală căptușit căptușite căptușiți stație spălat educațional educațională închis ușor ușoare pătrat
`.split(/\s+/).filter((w) => /[ăâîșț]/.test(w));

/**
 * Cuvinte rămase dintr-o singură bucată („damă” → „dam”), reparate doar unde ce rămâne nu e alt cuvânt: „albă” → „alb”
 * sau „cană” → „can” rămân neatinse.
 */
const SINGLE_OK = new Set([
  "damă", "bluză", "vestă", "geacă", "jachetă", "fustă", "iarnă", "toamnă", "plajă", "neagră", "sticlă", "figurină",
  "pictură", "geantă", "pluș", "căciulă", "șosete", "șireturi", "șapcă", "bebeluș", "periuță", "rochiță", "pisică", "spumă",
]);

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "");
const pieces = (s: string) => s.trim().replace(/ +/g, " ");

/** Forma pe care o ia fiecare cuvânt în link → cuvântul întreg. */
function brokenForms(lost: RegExp): { re: RegExp; words: Map<string, string> } {
  const words = new Map<string, string>();
  for (const w of WORDS) {
    const broken = pieces(fold(w.replace(lost, " ")));
    if (broken === fold(w) || words.has(broken)) continue;
    if (broken.includes(" ") || SINGLE_OK.has(w)) words.set(broken, w);
  }
  // Cele lungi întâi: „p pu i” (păpuși) înaintea lui „p pu” (păpușă).
  const all = [...words.keys()].sort((a, b) => b.length - a.length);
  return { re: new RegExp(`(?<![a-z0-9])(?:${all.join("|")})(?![a-z0-9])`, "gi"), words };
}

const FORMS: Partial<Record<StoreCode, ReturnType<typeof brokenForms>>> = {
  ozone: brokenForms(/[ăâîșț]/g),
  carrefour: brokenForms(/[șț]/g),
};

/** Magazinele ale căror nume vin din linkuri cu litere lipsă, deci se pot înlocui oricând cu varianta reparată. */
export const losesLetters = (store: StoreCode) => store in FORMS;

/** Numele făcut din link, cu cuvintele întregi; la celelalte magazine rămâne neschimbat. */
export function repairTitle(store: StoreCode, title: string): string {
  const forms = FORMS[store];
  if (!forms) return title;
  // Carrefour termină fiecare link cu începutul codului („papuci-dama-36-41-69-60510516”): 19 și 69 nu sunt din nume.
  const clean = store === "carrefour" ? title.replace(/(?<=\D.*) (19|69)$/, "") : title;
  const out = clean.replace(forms.re, (m) => forms.words.get(m.toLowerCase()) ?? m);
  return out.charAt(0).toUpperCase() + out.slice(1);
}
