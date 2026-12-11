import { SIMPLE_STORES, type SimpleStoreCode, type StoreCode } from "@tagwatch/shared";
import { cn } from "@/lib/cn";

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

/** Numele magazinului ca text, fără logo-uri: interfața rămâne monocromă. */
export function StoreChip({ store, className }: { store: StoreCode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-md bg-surface-2 px-2 text-[13px] font-medium text-ink-2",
        className,
      )}
    >
      {STORE_NAME[store]}
    </span>
  );
}
