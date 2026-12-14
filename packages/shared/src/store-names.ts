import type { StoreCode } from "./schemas";
import { SIMPLE_STORES, type SimpleStoreCode } from "./simple-stores";

/** Numele magazinelor, cum le scriem pe site și în alerte. */
export const STORE_NAME: Record<StoreCode, string> = {
  altex: "Altex",
  amazon: "Amazon",
  forit: "Forit",
  carrefour: "Carrefour",
  elefant: "Elefant",
  notino: "Notino",
  aboutyou: "About You",
  epantofi: "epantofi",
  jysk: "JYSK",
  ozone: "Ozone",
  f64: "f64",
  mobexpert: "Mobexpert",
  ...(Object.fromEntries(SIMPLE_STORES.map((s) => [s.code, s.name])) as Record<SimpleStoreCode, string>),
};
