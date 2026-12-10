import type { StoreCode } from "@tagwatch/shared";
import { cn } from "@/lib/cn";

export const STORE_NAME: Record<StoreCode, string> = {
  emag: "eMAG",
  altex: "Altex",
  amazon: "Amazon",
  aboutyou: "About You",
  forit: "Forit",
  carrefour: "Carrefour",
  epantofi: "epantofi",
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
