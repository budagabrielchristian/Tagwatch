import type { ReactNode } from "react";
import { Switch } from "@/components/Switch";

/* Piesele panoului de filtre (căutarea, produsele mele). */

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-2 text-body font-medium text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

export function CheckRow({ label, count, checked, onChange }: { label: string; count: number; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-body text-ink/85 transition-colors duration-150 hover:bg-surface-2">
      <input type="checkbox" checked={checked} onChange={onChange} className="h-4 w-4 accent-[var(--c-accent)]" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-meta tabular-nums text-ink-2">{count}</span>
    </label>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-body font-medium text-ink">{label}</p>
        <p className="mt-0.5 text-meta text-ink-2">{hint}</p>
      </div>
      <Switch label={label} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
