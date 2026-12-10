import { PASSWORD_RULES } from "@tagwatch/shared";
import { Check } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { TextField } from "./TextField";

/** Parola nouă, cu regulile bifate pe măsură ce le îndeplinești. */
export function PasswordField({
  label,
  name,
  error,
  className,
}: {
  label: string;
  name: string;
  error?: string | null;
  className?: string;
}) {
  const [value, setValue] = useState("");
  return (
    <div className={className}>
      <TextField
        label={label}
        name={name}
        type="password"
        autoComplete="new-password"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        error={error}
      />
      <ul className="mt-2.5 grid grid-cols-1 gap-x-4 gap-y-1.5 min-[420px]:grid-cols-2" aria-label="Regulile parolei">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(value);
          return (
            <li key={r.id} className={cn("flex items-center gap-2 text-sm transition-colors duration-150", ok ? "text-ink" : "text-ink-2")}>
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-[background-color,border-color,scale] duration-200",
                  ok ? "scale-110 border-good bg-good text-bg" : "border-line-strong",
                )}
              >
                {ok && <Check size={11} strokeWidth={3} />}
              </span>
              {r.label}
              <span className="sr-only">{ok ? ": îndeplinită" : ": lipsește"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
