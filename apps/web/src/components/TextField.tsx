import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  /** Text de ajutor sub câmp; eroarea îl înlocuiește. */
  hint?: ReactNode;
  error?: string | null;
}

export const inputClass =
  "h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-base text-ink outline-none " +
  "transition-[border-color,box-shadow] duration-150 placeholder:text-ink-2/70 " +
  "focus:border-link focus:ring-3 focus:ring-accent/20 aria-[invalid=true]:border-critical";

/** Câmp cu etichetă vizibilă; eroarea stă sub câmpul ei și e anunțată de cititoarele de ecran. */
export function TextField({ label, hint, error, type = "text", className, ...props }: TextFieldProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  const note = error ?? hint;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && shown ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={cn(inputClass, isPassword && "pr-12")}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown((s) => !s)}
            aria-label={shown ? "Ascunde parola" : "Arată parola"}
            aria-pressed={shown}
            className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-lg text-ink-2 transition-colors duration-150 hover:text-ink"
          >
            {shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        )}
      </div>
      {note && (
        <p id={`${id}-note`} className={cn("text-sm", error ? "text-critical" : "text-ink-2")} role={error ? "alert" : undefined}>
          {note}
        </p>
      )}
    </div>
  );
}
