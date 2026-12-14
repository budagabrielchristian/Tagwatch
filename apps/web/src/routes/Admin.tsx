import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Clock, Minus, RefreshCw, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AdminDenied, adminApi, adminToken, storeState, type Level, type StoreHealth } from "@/api/admin";
import { useMe } from "@/api/auth";
import { Button } from "@/components/Button";
import { STORE_NAME } from "@/components/StoreChip";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";

const ORDER: Level[] = ["bad", "warn", "pending", "ok", "off"];

const LEVEL: Record<Level, { label: string; icon: typeof Check; className: string }> = {
  ok: { label: "Merge", icon: Check, className: "bg-good/15 text-good" },
  warn: { label: "De urmărit", icon: AlertTriangle, className: "bg-warn/15 text-warn" },
  bad: { label: "Problemă", icon: X, className: "bg-critical/15 text-critical" },
  pending: { label: "Neverificat", icon: Clock, className: "bg-surface-2 text-ink-2" },
  off: { label: "Oprit", icon: Minus, className: "bg-surface-2 text-ink-2" },
};

const count = new Intl.NumberFormat("ro-RO");

/**
 * Starea tuturor magazinelor: cu bifă cele care merg, cu problema scrisă la celelalte.
 * Un cont de admin intră direct; altfel pagina cere tokenul de admin.
 */
export function Admin() {
  const { data: me, isLoading } = useMe();
  const [token, setToken] = useState(adminToken.get());
  if (isLoading) return null;
  if (me?.isAdmin) return <StoresBoard onDenied={() => toast.error("Contul nu mai e admin.")} />;
  if (!token) return <TokenForm onSave={setToken} />;
  return (
    <StoresBoard
      onDenied={() => {
        adminToken.clear();
        setToken(null);
        toast.error("Token greșit.");
      }}
    />
  );
}

function TokenForm({ onSave }: { onSave: (t: string) => void }) {
  const [value, setValue] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    adminToken.set(value.trim());
    onSave(value.trim());
  };
  return (
    <form onSubmit={submit} className="mx-auto flex max-w-md flex-col gap-4 rounded-lg border border-line bg-surface p-6">
      <h1 className="text-xl font-medium tracking-[-0.02em] text-ink">Starea magazinelor</h1>
      <label className="flex flex-col gap-2 text-sm text-ink-2">
        Tokenul de admin (ADMIN_TOKEN din apps/api/.env)
        <input
          type="password"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-11 rounded-lg border border-line-strong bg-bg px-3 text-body text-ink outline-none focus:border-ink/50"
        />
      </label>
      <Button type="submit">Deschide</Button>
      <p className="text-meta text-ink-2">Rămâne doar în tab-ul ăsta și se șterge când îl închizi.</p>
    </form>
  );
}

function StoresBoard({ onDenied }: { onDenied: () => void }) {
  const qc = useQueryClient();
  const stores = useQuery({
    queryKey: ["admin-stores"],
    queryFn: async () => {
      try {
        return await adminApi.stores();
      } catch (e) {
        if (e instanceof AdminDenied) onDenied();
        throw e;
      }
    },
    refetchInterval: 60_000,
  });
  const check = useMutation({
    mutationFn: (list?: string[]) => adminApi.checkNow(list),
    onSuccess: (_, list) => {
      toast.success(list ? `Verificăm ${STORE_NAME[list[0] as StoreHealth["store"]] ?? list[0]} acum.` : "Verificăm toate magazinele, unul câte unul.");
      // Verificarea durează (5 s între pagini): reîncărcăm de câteva ori.
      for (const ms of [8_000, 20_000, 45_000]) setTimeout(() => qc.invalidateQueries({ queryKey: ["admin-stores"] }), ms);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "N-a mers."),
  });

  if (stores.isPending) return <p className="text-ink-2">Se încarcă…</p>;
  if (stores.isError) return <p className="text-critical">Nu s-a putut încărca starea: {stores.error.message}</p>;

  const rows = stores.data
    .map((s) => ({ s, state: storeState(s) }))
    .sort((a, b) => ORDER.indexOf(a.state.level) - ORDER.indexOf(b.state.level) || STORE_NAME[a.s.store].localeCompare(STORE_NAME[b.s.store]));
  const totals = Object.fromEntries(ORDER.map((l) => [l, rows.filter((r) => r.state.level === l).length])) as Record<Level, number>;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-medium leading-tight tracking-[-0.03em] text-ink sm:text-4xl">Starea magazinelor</h1>
          <p className="mt-2 text-body text-ink-2">
            {totals.ok} merg · {totals.bad} cu probleme · {totals.warn} de urmărit · {totals.pending} neverificate · {totals.off} oprite
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => void stores.refetch()} aria-label="Reîncarcă starea">
            <RefreshCw className={cn("size-4", stores.isFetching && "animate-spin")} />
            Reîncarcă
          </Button>
          <Button onClick={() => check.mutate(undefined)} disabled={check.isPending}>
            Verifică toate acum
          </Button>
        </div>
      </header>

      <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
        {rows.map(({ s, state }) => (
          <StoreRow key={s.store} s={s} level={state.level} lines={state.lines} onCheck={() => check.mutate([s.store])} busy={check.isPending} />
        ))}
      </ul>
      <p className="text-meta text-ink-2">
        Verificarea zilnică citește trei produse cunoscute din fiecare magazin. Când un magazin își schimbă pagina sau ne
        blochează, primim și un email (ALERT_EMAIL).
      </p>
    </div>
  );
}

function StoreRow({ s, level, lines, onCheck, busy }: { s: StoreHealth; level: Level; lines: string[]; onCheck: () => void; busy: boolean }) {
  const { label, icon: Icon, className } = LEVEL[level];
  const meta = [
    s.check && s.check.status !== "empty" ? `verificat ${formatRelative(s.check.at)}` : null,
    s.lastOkAt ? `ultima citire reușită ${formatRelative(s.lastOkAt)}` : null,
    s.attempts24h ? `24h: ${s.ok}/${s.attempts24h} citiri` : null,
    s.products ? `${count.format(s.products)} produse urmărite` : null,
    s.catalogItems ? `catalog ${count.format(s.catalogItems)}` : null,
  ].filter(Boolean);
  return (
    <li className="flex items-start gap-4 p-4 sm:px-5">
      <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full", className)} title={label}>
        <Icon className="size-4" strokeWidth={2.5} aria-label={label} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-body font-medium text-ink">{STORE_NAME[s.store]}</span>
          <span className="text-meta text-ink-2">{meta.join(" · ")}</span>
        </div>
        {lines.length > 0 && (
          <ul className={cn("mt-1.5 flex flex-col gap-0.5 text-meta leading-5", level === "bad" ? "text-critical" : level === "warn" ? "text-warn" : "text-ink-2")}>
            {lines.map((l, i) => (
              <li key={i} className="break-words">
                {l}
              </li>
            ))}
          </ul>
        )}
      </div>
      {s.scraper && (
        <Button variant="ghost" className="h-9 shrink-0 px-3 text-meta" onClick={onCheck} disabled={busy}>
          Verifică
        </Button>
      )}
    </li>
  );
}
