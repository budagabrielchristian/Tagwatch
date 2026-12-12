/**
 * Starea produsului: nou, resigilat, recondiționat sau second-hand. Un produs folosit e mai ieftin fiindcă e folosit,
 * nu fiindcă e redus, deci îl marcăm peste tot și nu-l numim „cel mai mic preț” lângă cele noi.
 *
 * Fișierul nu importă nimic, ca să-l poată folosi și scraper-ul.
 */
export const CONDITIONS = ["new", "open_box", "refurbished", "used"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const CONDITION_LABEL: Record<Condition, string> = {
  new: "Nou",
  open_box: "Resigilat",
  refurbished: "Recondiționat",
  used: "Second-hand",
};

/** Stările în care un magazin vinde același dispozitiv, fiecare cu prețul ei (Flip), de la cea mai uzată. */
export const GRADES = [
  { id: "uzat", code: "UZAT", label: "Uzat" },
  { id: "bun", code: "BUN", label: "Bun" },
  { id: "foarte-bun", code: "FOARTE_BUN", label: "Foarte bun" },
  { id: "excelent", code: "EXCELENT", label: "Excelent" },
  { id: "ca-nou", code: "CA_NOU", label: "Ca nou" },
] as const;
export type Grade = (typeof GRADES)[number];

/** Starea din parametrul `shape` al unui link Flip („Foarte bun”); null când linkul nu alege una. */
export const gradeFromParam = (shape: string | null): Grade | null =>
  GRADES.find((g) => g.label.toLowerCase() === shape?.trim().toLowerCase()) ?? null;

/** Magazinul vinde fiecare produs în mai multe stări: se urmărește o stare anume, nu pagina întreagă. */
export const hasGrades = (store: string): boolean => store === "flip";

/** Linkul unui produs cu stări, fără starea aleasă: de aici trebuie aleasă una înainte de urmărire. */
export const needsGrade = (p: { store: string; externalId: string }): boolean => hasGrades(p.store) && !p.externalId.includes(":");

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");

/**
 * Starea, după magazin și nume; numele bate ce declară pagina, fiindcă multe magazine scriu „NewCondition” la orice.
 * `declared`: `itemCondition` din JSON-LD, când pagina a fost citită.
 */
export function conditionOf(store: string, title: string, declared?: string | null): Condition {
  const t = plain(title);
  // Okian vinde doar cărți: „refurbished” într-un titlu de carte nu spune nimic despre carte.
  if (store !== "okian") {
    // „resigilat”, nu „resigilabil” (pungi, ambalaje).
    if (/\bresigilat[aei]?\b/.test(t)) return "open_box";
    if (/\b(reconditionat[aei]?|refurbished)\b/.test(t)) return "refurbished";
    // „Second hand” apare și în titluri de cărți, deci îl credem doar la magazinele de electronice.
    if ((store === "f64" || store === "forit") && /\bsecond[ -]?hand\b/.test(t)) return "used";
  }
  // Flip declară „UsedCondition”, dar își verifică și repară dispozitivele: recondiționate, cum le numește și el.
  if (hasGrades(store)) return declared && /NewCondition/i.test(declared) ? "new" : "refurbished";
  if (declared && /RefurbishedCondition/i.test(declared)) return "refurbished";
  if (declared && /UsedCondition/i.test(declared)) return "used";
  return "new";
}
