import { STORE_NAME, type StoreCode } from "@tagwatch/shared";
import { cn } from "@/lib/cn";

export { STORE_NAME };

/** Numele magazinului ca text, fără logo-uri: interfața rămâne monocromă. */
export function StoreChip({ store, className }: { store: StoreCode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-md bg-surface-2 px-2 text-meta font-medium text-ink-2",
        className,
      )}
    >
      {STORE_NAME[store]}
    </span>
  );
}
