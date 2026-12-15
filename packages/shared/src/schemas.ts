import { z } from "zod";
import { CONDITIONS } from "./condition";
import { SIMPLE_STORES, type SimpleStoreCode } from "./simple-stores";

/**
 * Magazinele pe care le putem citi (docs/surse-scraping.md). eMAG, Flanco și celelalte care cer acord
 * nu sunt aici până nu-l avem. Altex permite în termeni, dar adesea nu ne răspunde: atunci produsul apare „blocat”.
 */
export const StoreCode = z.enum([
  "altex", "amazon", "forit", "carrefour", "elefant", "notino", "aboutyou", "epantofi", "jysk", "ozone", "f64", "mobexpert",
  // Magazinele „simple” (simple-stores.ts), aceleași coduri în aceeași ordine.
  "hornbach", "bonami", "okian", "flip", "technomani", "tefal", "springfarma", "animax", "autobon",
  "hamza", "teilor", "daar", "lensa", "mac", "obsentum", "lidl", "motivi", "beautymania", "gymbeam",
]);
export type StoreCode = z.infer<typeof StoreCode>;
// Fiecare magazin simplu trebuie să aibă cod aici; altfel tipul de mai jos nu se compilează.
const SIMPLE_CODES_ARE_STORES: SimpleStoreCode extends StoreCode ? true : never = true;
void SIMPLE_CODES_ARE_STORES;

/** Starea produsului (`condition.ts`); lipsă = nou. */
export const ConditionCode = z.enum(CONDITIONS);

export const Currency = z.enum(["RON", "EUR"]);
export type Currency = z.infer<typeof Currency>;

/** Verdictul detectorului pentru o reducere anunțată de magazin. */
export const VerdictCode = z.enum([
  "REALA",
  "UMFLATA",
  "EXAGERATA",
  "FALSA",
  "DATE_INSUFICIENTE",
]);
export type VerdictCode = z.infer<typeof VerdictCode>;

/**
 * Starea verificării unui produs (scraping-ul rulează în fundal).
 * `blocked`: magazinul nu ne-a răspuns sau ne-a blocat; reîncercăm la `retryAt` (peste 30 de minute).
 * `gone`: produsul a fost scos de pe site; nu se mai vinde, dar istoricul rămâne.
 */
export const ScrapeState = z.enum(["queued", "fetching", "done", "failed", "blocked", "gone"]);
export type ScrapeState = z.infer<typeof ScrapeState>;

/**
 * Magazinele de la care citim acum prețurile (au parser și ne răspund). Restul sunt recunoscute ca linkuri,
 * dar adăugarea răspunde „Încă nu putem citi prețurile de la …”. Trebuie să fie aceleași cu `STORES` din scraper.
 */
export const LIVE_STORES: readonly StoreCode[] = [
  "carrefour", "elefant", "f64", "forit", "jysk", "mobexpert", "notino", "ozone",
  ...SIMPLE_STORES.map((s) => s.code),
];

/** Ce putem citi de la fiecare magazin. Ce lipsește apare în aplicație ca „Nu există date”. */
export const STORE_DATA: Record<StoreCode, { listPrice: boolean; stock: boolean }> = {
  altex: { listPrice: true, stock: true },
  amazon: { listPrice: true, stock: true },
  forit: { listPrice: true, stock: true },
  carrefour: { listPrice: true, stock: true },
  elefant: { listPrice: true, stock: true },
  notino: { listPrice: true, stock: true },
  aboutyou: { listPrice: true, stock: true },
  epantofi: { listPrice: true, stock: true },
  jysk: { listPrice: true, stock: false },
  // Ozone afișează „PRP” (prețul recomandat) ca preț tăiat.
  ozone: { listPrice: true, stock: true },
  f64: { listPrice: true, stock: true },
  mobexpert: { listPrice: true, stock: true },
  // Magazinele simple: prețul tăiat și stocul doar unde pagina le spune.
  ...(Object.fromEntries(SIMPLE_STORES.map((s) => [s.code, { listPrice: s.listPrice !== null, stock: s.stock }])) as Record<SimpleStoreCode, { listPrice: boolean; stock: boolean }>),
};

const Bani = z.number().int().nonnegative();
const IsoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Un punct pe zi din istoric. `priceBani` e null când produsul n-a fost în stoc sau lipsesc date. */
export const PricePoint = z.object({
  day: IsoDay,
  priceBani: Bani.nullable(),
  /** Prețul tăiat afișat de magazin în ziua respectivă. */
  listPriceBani: Bani.nullable(),
});
export type PricePoint = z.infer<typeof PricePoint>;

export const Verdict = z.object({
  code: VerdictCode,
  /** Prima zi a reducerii curente. Ferestrele de comparație se calculează înainte de ea. */
  since: IsoDay,
  /** Reducerea anunțată, ca fracție (0.2 = 20%). */
  advertisedPct: z.number(),
  /** Reducerea față de prețul „normal” de acum 1–3 luni. Null când nu avem destule date. */
  realPct: z.number().nullable(),
  min30Bani: Bani.nullable(),
  normalBani: Bani.nullable(),
  /** În câte din ultimele 90 de zile s-a vândut efectiv la prețul tăiat. */
  listPriceSeenDays: z.number().int().nonnegative(),
  /** Câte zile de istoric avem. */
  trackedDays: z.number().int().nonnegative(),
});
export type Verdict = z.infer<typeof Verdict>;

/** O mărime (sau cantitate, culoare) a unui produs, cu linkul, prețul și stocul ei. */
export const ProductVariant = z.object({
  label: z.string(),
  url: z.string(),
  priceBani: z.number().int().nullable(),
  inStock: z.boolean().nullable(),
});
export type ProductVariant = z.infer<typeof ProductVariant>;

export const ProductSummary = z.object({
  id: z.string(),
  store: StoreCode,
  externalId: z.string(),
  url: z.string(),
  title: z.string(),
  currency: Currency,
  priceBani: Bani.nullable(),
  listPriceBani: Bani.nullable(),
  /** Prețul de la verificarea anterioară, ca să arătăm o scădere proaspătă. */
  previousPriceBani: Bani.nullable(),
  /** Fără stoc: ultimul preț afișat de magazin. Nu poți cumpăra la el, deci nu intră în `priceBani`, istoric sau verdict. */
  lastPriceBani: Bani.nullable().optional(),
  /** null: magazinul nu spune (JYSK). */
  inStock: z.boolean().nullable(),
  min30Bani: Bani.nullable(),
  /** Ultimele 30 de zile, câte un preț pe zi (null = fără stoc). */
  spark: z.array(Bani.nullable()),
  /** Prezent doar când magazinul anunță o reducere acum. */
  verdict: Verdict.nullable(),
  watching: z.boolean(),
  scrape: ScrapeState,
  lastCheckedAt: z.string().nullable(),
  /** Când reîncercăm, dacă magazinul ne-a blocat (`scrape: "blocked"`). */
  retryAt: z.string().nullable(),
  addedAt: z.string(),
  /** Fotografia produsului (URL). Null până avem una. */
  imageUrl: z.string().nullable(),
  /** Mărimea (sau cantitatea, culoarea, starea) urmărită, ca „mărimea 38”; null când produsul nu are variante. */
  variant: z.string().nullable(),
  condition: ConditionCode.optional(),
  /** Tipul produsului după nume („Telefoane”, „Cărți”), ca în căutare; null când nu-l recunoaștem. */
  category: z.string().nullable().optional(),
});
export type ProductSummary = z.infer<typeof ProductSummary>;

/** Același produs (și aceeași mărime) într-un magazin, găsit după codul de bare. */
export const StoreOffer = z.object({
  store: StoreCode,
  url: z.string(),
  /** null când nu e în stoc. */
  priceBani: Bani.nullable(),
  /** Fără stoc: ultimul preț afișat de magazin. Nu poți cumpăra la el, deci nu intră în `priceBani`, istoric sau verdict. */
  lastPriceBani: Bani.nullable().optional(),
  currency: Currency,
  /** null: magazinul nu spune. */
  inStock: z.boolean().nullable(),
  lastCheckedAt: z.string().nullable(),
  /** `blocked`: magazinul nu ne-a răspuns, reîncercăm la `retryAt`; `gone`: nu se mai vinde. */
  state: z.enum(["ok", "blocked", "gone"]),
  retryAt: z.string().nullable(),
  /** Oferta magazinului în care utilizatorul a adăugat produsul. */
  tracked: z.boolean(),
  /** Pagina produsului la noi, ca să-l poți urmări și acolo. */
  productId: z.string().optional(),
  /** Numele de la magazin, la ofertele găsite după nume (să verifici că e același model). */
  title: z.string().optional(),
  /** Cum am găsit oferta: produsul deschis, după codul de bare sau după nume (marcă, model, memorie). */
  match: z.enum(["own", "barcode", "name"]).optional(),
  condition: ConditionCode.optional(),
  /** Starea dispozitivului recondiționat („Bun”, „Ca nou”), când magazinul are mai multe. */
  grade: z.string().optional(),
});
export type StoreOffer = z.infer<typeof StoreOffer>;

export const ProductDetail = ProductSummary.extend({
  /** false: utilizatorul doar s-a uitat la produs, nu-l urmărește (pagina oferă „Urmărește”). Lipsă = îl urmărește. */
  tracked: z.boolean().optional(),
  /** Mărimile paginii (de la ultima citire), ca să alegi una când începi să-l urmărești. */
  variants: z.array(ProductVariant).optional(),
  history: z.array(PricePoint),
  /** Prețul de azi în fiecare magazin unde am găsit produsul, inclusiv cel urmărit. */
  offers: z.array(StoreOffer),
});
export type ProductDetail = z.infer<typeof ProductDetail>;

export const WatchRule = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("any_drop") }),
  z.object({ kind: z.literal("below"), targetBani: z.number().int().positive() }),
  z.object({ kind: z.literal("restock") }),
]);
export type WatchRule = z.infer<typeof WatchRule>;

/** Unde pleacă o alertă. */
export const AlertChannel = z.enum(["email", "telegram"]);
export type AlertChannel = z.infer<typeof AlertChannel>;
/** Canalele unei alerte: cel puțin unul, fiecare o dată. */
export const AlertChannels = z
  .array(AlertChannel)
  .min(1, "Alege cel puțin un canal.")
  .transform((list) => AlertChannel.options.filter((c) => list.includes(c)));

export const Watch = z.object({
  id: z.string(),
  productId: z.string(),
  rule: WatchRule,
  /** Scăderea minimă care declanșează alerta (fracție), opțională. */
  minDropPct: z.number().min(0).max(0.9).nullable(),
  active: z.boolean(),
  /** Pe ce canale pleacă alerta: email, Telegram sau amândouă. */
  channels: AlertChannels.default(["email"]),
  /** Când a plecat ultima dată; null dacă n-a sunat încă. */
  lastSentAt: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type Watch = z.infer<typeof Watch>;

export const AddProductInput = z.object({
  url: z.string().min(1),
  /** Din rezultatul căutării, ca produsul să aibă nume și poză înainte de prima citire. */
  title: z.string().optional(),
  imageUrl: z.string().nullable().optional(),
  /** Mărimea aleasă; `url` e atunci linkul mărimii. */
  variant: z.string().optional(),
});

/** Un produs găsit după nume, într-un magazin. */
export const SearchResult = z.object({
  store: StoreCode,
  externalId: z.string(),
  url: z.string(),
  title: z.string(),
  priceBani: z.number().int().nullable(),
  /** Fără stoc: ultimul preț afișat de magazin. Nu poți cumpăra la el, deci nu intră în `priceBani`, istoric sau verdict. */
  lastPriceBani: Bani.nullable().optional(),
  currency: Currency,
  imageUrl: z.string().nullable(),
  /** Mărimile, când produsul are; utilizatorul alege una înainte să-l urmărească. */
  variants: z.array(ProductVariant).optional(),
  /** Mărimile scrise în nume, când nu se alege una anume („Papuci damă 36 41”): doar pentru filtrul de mărime. */
  sizes: z.array(z.string()).optional(),
  /** Pentru filtrele paginii de căutare; null când nu le știm. */
  category: z.string().nullable(),
  /** Marca, când o recunoaștem în nume. */
  brand: z.string().nullable().optional(),
  condition: ConditionCode.optional(),
  color: z.string().nullable(),
  /** Prețul tăiat afișat acum de magazin, dacă e o reducere. */
  listPriceBani: Bani.nullable(),
  /** `catalog`: găsit în sitemap-ul magazinului, nu-l urmărește încă nimeni, deci prețul nu e citit. */
  source: z.enum(["tracked", "catalog"]).optional(),
});
export type SearchResult = z.infer<typeof SearchResult>;
export type AddProductInput = z.infer<typeof AddProductInput>;

/** Deschide pagina unui produs fără să-l urmărești (de exemplu, din catalog). */
export const OpenProductInput = z.object({
  url: z.string().min(1),
  title: z.string().max(300).optional(),
});
export type OpenProductInput = z.infer<typeof OpenProductInput>;

export const UpsertWatchInput = z.object({
  productId: z.string(),
  rule: WatchRule,
  minDropPct: z.number().min(0).max(0.9).nullable(),
  channels: AlertChannels.default(["email"]),
});
export type UpsertWatchInput = z.infer<typeof UpsertWatchInput>;

export const TelegramChannel = z.object({
  linked: z.boolean(),
  /** Codul de legare pe care utilizatorul îl trimite botului. */
  code: z.string().nullable(),
  /** false: botul nu e pornit pe server (lipsește tokenul); alertele pe Telegram pleacă atunci pe email. */
  available: z.boolean().default(true),
  /** Numele botului, pentru linkul t.me care trimite singur codul. */
  botUsername: z.string().nullable().optional(),
});
export type TelegramChannel = z.infer<typeof TelegramChannel>;

/* ---------------------------------------------------------------- conturi și profil */

/** Utilizatorul conectat. Parola nu iese niciodată din server. */
export const User = z.object({
  id: z.string(),
  email: z.email(),
  name: z.string(),
  createdAt: z.string(),
  /** Un cont fără parolă își poate seta una din profil. */
  hasPassword: z.boolean(),
  /** Cont de admin (`ADMIN_EMAILS` pe server): vede pagina /admin. */
  isAdmin: z.boolean().optional(),
});
export type User = z.infer<typeof User>;

export const PASSWORD_MIN = 8;

/** Regulile parolei, în ordinea în care le arată formularul. */
export const PASSWORD_RULES = [
  { id: "length", label: `Cel puțin ${PASSWORD_MIN} caractere`, test: (v: string) => v.length >= PASSWORD_MIN },
  { id: "upper", label: "O literă mare", test: (v: string) => /\p{Lu}/u.test(v) },
  { id: "digit", label: "O cifră", test: (v: string) => /\d/.test(v) },
  { id: "symbol", label: "Un simbol, ca ! sau #", test: (v: string) => /[^\p{L}\d\s]/u.test(v) },
] as const;

export const Password = z
  .string()
  .max(200)
  .refine((v) => PASSWORD_RULES.every((r) => r.test(v)), {
    message: `Parola are nevoie de cel puțin ${PASSWORD_MIN} caractere, o literă mare, o cifră și un simbol.`,
  });

export const RegisterInput = z.object({
  name: z.string().trim().min(2, "Scrie-ți numele (cel puțin 2 litere).").max(60),
  email: z.email("Emailul nu pare corect."),
  password: Password,
});
export type RegisterInput = z.infer<typeof RegisterInput>;

export const LoginInput = z.object({
  email: z.email("Emailul nu pare corect."),
  password: z.string().min(1, "Scrie parola."),
});
export type LoginInput = z.infer<typeof LoginInput>;

export const UpdateAccountInput = z.object({
  name: RegisterInput.shape.name.optional(),
  email: RegisterInput.shape.email.optional(),
});
export type UpdateAccountInput = z.infer<typeof UpdateAccountInput>;

export const ChangePasswordInput = z.object({
  current: z.string().min(1, "Scrie parola de acum."),
  next: RegisterInput.shape.password,
});
export type ChangePasswordInput = z.infer<typeof ChangePasswordInput>;

/** Tipurile de mărimi: la pantofi (38), haine (M) și blugi (talia, 28). */
export const SizeKind = z.enum(["shoes", "clothes", "jeans"]);
export type SizeKind = z.infer<typeof SizeKind>;

export const SizeProfile = z.object({
  shoes: z.string().nullable(),
  clothes: z.string().nullable(),
  jeans: z.string().nullable(),
});
export type SizeProfile = z.infer<typeof SizeProfile>;

/** Ce tip de mărime are o categorie de produse; null pentru categoriile fără mărimi. */
export function sizeKindFor(category: string | null): SizeKind | null {
  if (!category) return null;
  if (/pantofi|sneakers|cizme|ghete|sandale|încălțăminte/i.test(category)) return "shoes";
  if (/blugi/i.test(category)) return "jeans";
  if (/geci|haine|tricouri|hanorace|rochii|pulovere|îmbrăcăminte/i.test(category)) return "clothes";
  return null;
}

/** Mărimile din care alegi în profil, pe tipuri. */
export const SIZE_OPTIONS: Record<SizeKind, { name: string; sizes: string[] }> = {
  shoes: { name: "Pantofi", sizes: ["35", "36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46"] },
  clothes: { name: "Haine", sizes: ["XS", "S", "M", "L", "XL", "XXL"] },
  jeans: { name: "Blugi (talie)", sizes: ["24", "25", "26", "27", "28", "29", "30", "31", "32", "33", "34", "36"] },
};

/** Cum scriem varianta urmărită: „mărimea 38” la haine și pantofi, „50 ml” la parfumuri. */
export function variantLabel(label: string, category: string | null): string {
  return sizeKindFor(category) ? `mărimea ${label}` : label;
}

const Clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Ora are forma 22:00.");

export const UserSettings = z.object({
  notifications: z.object({
    /** Canalele alese dinainte la o alertă nouă. Fiecare alertă își are apoi canalele ei. */
    channels: AlertChannels.default(["email"]),
    /** Un email lunea dimineața cu ce s-a schimbat în săptămâna trecută. */
    weeklyDigest: z.boolean(),
    /** În intervalul ăsta alertele așteaptă până dimineața. */
    quietHours: z.object({ enabled: z.boolean(), from: Clock, to: Clock }),
  }),
  preferences: z.object({
    /** Magazinele în care caută bara de căutare. */
    stores: z.array(StoreCode).min(1, "Alege cel puțin un magazin."),
    /** Scăderea minimă propusă implicit la o alertă nouă (fracție), sau null pentru orice scădere. */
    defaultMinDropPct: z.number().min(0).max(0.5).nullable(),
    /** Mărimile tale, alese dinainte la produsele cu mărimi și în filtrul de mărime. */
    sizes: SizeProfile.default({ shoes: null, clothes: null, jeans: null }),
  }),
});
export type UserSettings = z.infer<typeof UserSettings>;

export const UserStats = z.object({
  tracked: z.number().int(),
  activeAlerts: z.number().int(),
  /** Reduceri evaluate de detector la produsele urmărite. */
  discountsChecked: z.number().int(),
  /** Dintre ele, câte erau false, umflate sau exagerate. */
  misleadingCaught: z.number().int(),
  /** Cât e sub prețul normal la reducerile reale de acum, pe monede. */
  realSavings: z.array(z.object({ currency: Currency, bani: z.number().int() })),
});
export type UserStats = z.infer<typeof UserStats>;

/** Setările unui cont nou: toate magazinele, alerte pe email, liniște noaptea. */
export const defaultSettings = (): UserSettings => ({
  notifications: {
    channels: ["email"],
    weeklyDigest: false,
    quietHours: { enabled: true, from: "22:00", to: "08:00" },
  },
  preferences: { stores: [...StoreCode.options], defaultMinDropPct: null, sizes: { shoes: null, clothes: null, jeans: null } },
});

export const ForgotPasswordInput = z.object({ email: z.email("Emailul nu pare corect.") });
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordInput>;

/** Parola nouă, cu tokenul din linkul primit pe email. */
export const ResetPasswordInput = z.object({ token: z.string().min(20).max(200), password: Password });
export type ResetPasswordInput = z.infer<typeof ResetPasswordInput>;

/** Scorul de sinceritate al unui magazin (`honesty.ts`), din reducerile produselor urmărite în ultimul an. */
export const StoreHonesty = z.object({
  store: StoreCode,
  computedAt: z.string(),
  /** Produse cu cel puțin un preț în ultimul an. */
  products: z.number().int(),
  trackedDays: z.number().int(),
  /** Reduceri anunțate (preț tăiat), cu tot cu cele fără destul istoric. */
  discounts: z.number().int(),
  /** Reduceri cu destul istoric ca să le dăm un verdict. */
  checked: z.number().int(),
  counts: z.record(VerdictCode, z.number().int()),
  /** Partea reducerilor verificate care au fost reale; null sub pragul de reduceri verificate. */
  realShare: z.number().nullable(),
  avgAdvertisedPct: z.number().nullable(),
  /** Cât a scăzut prețul de fapt, față de prețul obișnuit (poate fi negativ: a crescut). */
  avgRealPct: z.number().nullable(),
  /** Schimbări de preț pe produs, la 30 de zile. */
  changesPer30: z.number().nullable(),
  /** Partea zilelor în care produsele aveau un preț tăiat afișat. */
  discountedShare: z.number().nullable(),
});
export type StoreHonesty = z.infer<typeof StoreHonesty>;

/** Un produs din „Trending”: câte conturi îl urmăresc și dacă e și al tău. Nimic despre cine îl urmărește. */
export const TrendingProduct = ProductSummary.extend({
  watchers: z.number().int(),
  mine: z.boolean(),
});
export type TrendingProduct = z.infer<typeof TrendingProduct>;
