import { CONDITION_LABEL, type Condition } from "@tagwatch/shared";
import { Link } from "react-router";
import { cn } from "@/lib/cn";

/**
 * Eticheta unui produs care nu e nou („Recondiționat · Bun”). La cele noi nu apare nimic.
 * `guide`: devine link spre explicația stărilor (nu în carduri, care sunt deja linkuri).
 */
export function ConditionBadge({
  condition,
  grade,
  guide = false,
  className,
}: {
  condition: Condition | undefined;
  grade?: string | null;
  guide?: boolean;
  className?: string;
}) {
  if (!condition || condition === "new") return null;
  const text = `${CONDITION_LABEL[condition]}${grade ? ` · ${grade}` : ""}`;
  const look = cn("inline-flex h-5 items-center whitespace-nowrap rounded-md bg-warn/15 px-1.5 text-[12px] font-medium text-warn", className);
  if (!guide) return <span className={look}>{text}</span>;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className={look}>{text}</span>
      <Link to="/stare-produse" className="inline-flex min-h-11 items-center text-[13px] text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">
        Ce înseamnă?
      </Link>
    </span>
  );
}
