import {
  ChangePasswordInput,
  LIVE_STORES,
  SIZE_OPTIONS,
  SizeKind,
  UpdateAccountInput,
  type StoreCode,
  type User,
  type UserSettings,
} from "@tagwatch/shared";
import { Bell, ChartNoAxesColumn, Database, Download, SlidersHorizontal, Trash, UserRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { AlertDialog } from "radix-ui";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import {
  initials,
  useChangePassword,
  useDeleteAccount,
  useMe,
  useSaveSettings,
  useSettings,
  useStats,
  useUpdateAccount,
} from "@/api/auth";
import { api, ApiError } from "@/api/client";
import { useTelegram } from "@/api/queries";
import { ChannelPicker, telegramNote } from "@/components/alerts/ChannelPicker";
import { Button } from "@/components/Button";
import { STORE_NAME } from "@/components/StoreChip";
import { Switch } from "@/components/Switch";
import { PasswordField } from "@/components/PasswordField";
import { inputClass, TextField } from "@/components/TextField";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import { heroRise } from "@/motion/presets";
import { dur, ease, spring } from "@/motion/tokens";

const SECTIONS = [
  { id: "statistici", label: "Statistici", icon: ChartNoAxesColumn },
  { id: "cont", label: "Contul", icon: UserRound },
  { id: "notificari", label: "Notificări", icon: Bell },
  { id: "preferinte", label: "Preferințe", icon: SlidersHorizontal },
  { id: "date", label: "Datele tale", icon: Database },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

/** Secțiunea deschisă stă în adresă (?sectiune=), ca reîncărcarea și Înapoi să păstreze locul. */
function useSection(): [SectionId, (id: SectionId) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get("sectiune");
  const current = SECTIONS.some((x) => x.id === raw) ? (raw as SectionId) : "statistici";
  return [current, (id) => setParams(id === "statistici" ? {} : { sectiune: id }, { preventScrollReset: true })];
}

const card = "rounded-lg border border-line bg-surface p-5 sm:p-7";

function Section({ id, title, lead, children }: { id: string; title: string; lead?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={card}>
      <h2 id={`${id}-h`} className="text-xl tracking-[-0.025em] text-ink">
        {title}
      </h2>
      {lead && <p className="mt-1 text-body text-ink-2">{lead}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function Profile() {
  const { data: me } = useMe();
  const [section, setSection] = useSection();
  if (!me) return null;
  const since = new Intl.DateTimeFormat("ro-RO", { month: "long", year: "numeric" }).format(new Date(me.createdAt));

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8">
      <motion.header
        variants={heroRise}
        custom={0}
        initial="hidden"
        animate="shown"
        className="flex items-center gap-5"
      >
        <span
          aria-hidden="true"
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(140deg,#2f5bf5,#1e8fd6)] text-xl font-medium text-white ring-1 ring-white/15 sm:h-20 sm:w-20 sm:text-2xl"
        >
          {initials(me.name)}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-[clamp(1.75rem,4vw,2.5rem)] leading-tight tracking-[-0.035em] text-ink">{me.name}</h1>
          <p className="mt-1 truncate text-body text-ink-2">
            {me.email} · cont din {since}
          </p>
        </div>
      </motion.header>

      <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
        <SectionTabs current={section} onSelect={setSection} />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={section}
            id={`panel-${section}`}
            role="tabpanel"
            aria-labelledby={`tab-${section}`}
            initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { ...spring.punchy, filter: { duration: 0.2 } } }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.12, ease: ease.in } }}
            className="min-w-0"
          >
            {section === "statistici" && <Stats />}
            {section === "cont" && <Account me={me} />}
            {section === "notificari" && <SettingsPanel only="notificari" />}
            {section === "preferinte" && <SettingsPanel only="preferinte" />}
            {section === "date" && <DangerZone />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/** File verticale pe desktop, un rând care se derulează pe telefon. Săgețile mută între ele. */
function SectionTabs({ current, onSelect }: { current: SectionId; onSelect: (id: SectionId) => void }) {
  const refs = useRef<Partial<Record<SectionId, HTMLButtonElement | null>>>({});
  const move = (delta: number) => {
    const i = SECTIONS.findIndex((x) => x.id === current);
    const next = SECTIONS[(i + delta + SECTIONS.length) % SECTIONS.length]!.id;
    onSelect(next);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label="Secțiunile profilului"
      aria-orientation="vertical"
      onKeyDown={(e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowRight") (e.preventDefault(), move(1));
        if (e.key === "ArrowUp" || e.key === "ArrowLeft") (e.preventDefault(), move(-1));
      }}
      className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:sticky lg:top-24 lg:flex-col lg:self-start lg:overflow-visible"
    >
      {SECTIONS.map(({ id, label, icon: Icon }) => {
        const on = id === current;
        return (
          <button
            key={id}
            ref={(el) => {
              refs.current[id] = el;
            }}
            id={`tab-${id}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={`panel-${id}`}
            tabIndex={on ? 0 : -1}
            onClick={() => onSelect(id)}
            className={cn(
              "relative flex h-11 shrink-0 items-center gap-2.5 rounded-lg px-3.5 text-body transition-colors duration-150 lg:w-full",
              on ? "text-ink" : "text-ink-2 hover:text-ink",
            )}
          >
            {on && (
              <motion.span
                layoutId="profile-tab"
                className="absolute inset-0 rounded-lg border border-line bg-surface"
                transition={spring.punchy}
              />
            )}
            {on && (
              <motion.span
                layoutId="profile-tab-bar"
                className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-link lg:inset-x-auto lg:inset-y-2.5 lg:left-0 lg:h-auto lg:w-0.5"
                transition={spring.punchy}
              />
            )}
            <Icon size={17} aria-hidden="true" className={cn("relative transition-colors duration-150", on ? "text-link" : "")} />
            <span className="relative">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- statistici */

function Stats() {
  const { data } = useStats();
  const tiles = [
    { label: "Produse urmărite", value: data?.tracked },
    { label: "Alerte active", value: data?.activeAlerts },
    { label: "Reduceri verificate", value: data?.discountsChecked },
    { label: "Reduceri înșelătoare prinse", value: data?.misleadingCaught },
  ];
  const savings = data?.realSavings ?? [];
  return (
    <section aria-labelledby="statistici-h">
      <h2 id="statistici-h" className="mb-4 text-xl tracking-[-0.025em] text-ink">
        Statistici
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t, i) => (
          <motion.li
            key={t.label}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0, transition: { ...spring.punchy, delay: 0.06 + i * 0.05 } }}
            className="flex flex-col justify-between gap-6 rounded-lg border border-line bg-surface p-4 sm:p-5"
          >
            <span className="text-sm leading-snug text-ink-2">{t.label}</span>
            <span className="font-display text-[2.25rem] leading-none tracking-[-0.04em] text-ink tabular-nums">
              {t.value ?? <span className="inline-block h-8 w-10 animate-pulse rounded-md bg-surface-2 align-middle" />}
            </span>
          </motion.li>
        ))}
      </ul>
      {data && (
        <p className="mt-3 px-1 text-body text-ink-2">
          {savings.length > 0 ? (
            <>
              La reducerile reale de acum, prețurile sunt cu{" "}
              <span className="text-ink">{savings.map((s) => formatMoney(s.bani, s.currency)).join(" și ")}</span> sub
              prețul lor normal.
            </>
          ) : (
            "Când apare o reducere reală la produsele tale, aici vezi cât e sub prețul normal."
          )}
        </p>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- contul */

function Account({ me }: { me: User }) {
  const update = useUpdateAccount();
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const parsed = UpdateAccountInput.safeParse({ name: form.get("name"), email: form.get("email") });
    if (!parsed.success) {
      const out: typeof errors = {};
      for (const i of parsed.error.issues) out[String(i.path[0]) as "name" | "email"] ??= i.message;
      return setErrors(out);
    }
    setErrors({});
    update.mutate(parsed.data, {
      onSuccess: () => toast("Am salvat datele contului."),
      onError: (err) =>
        err instanceof ApiError && err.data?.field ? setErrors({ [err.data.field]: err.message }) : toast.error(err.message),
    });
  };

  return (
    <Section id="cont" title="Contul" lead="Numele apare doar în aplicație. Emailul îl folosim la conectare și la alertele pe email.">
      <form noValidate onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nume" name="name" defaultValue={me.name} autoComplete="name" error={errors.name} />
        <TextField label="Email" name="email" type="email" defaultValue={me.email} autoComplete="email" error={errors.email} />
        <div className="sm:col-span-2">
          <Button type="submit" disabled={update.isPending}>
            {update.isPending ? "Se salvează…" : "Salvează datele"}
          </Button>
        </div>
      </form>
      <div className="my-7 h-px bg-line" />
      <PasswordForm hasPassword={me.hasPassword} />
    </Section>
  );
}

function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const change = useChangePassword();
  const [errors, setErrors] = useState<{ current?: string; next?: string }>({});
  const [key, setKey] = useState(0);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const parsed = ChangePasswordInput.safeParse({ current: hasPassword ? form.get("current") : "-", next: form.get("next") });
    if (!parsed.success) {
      const out: typeof errors = {};
      for (const i of parsed.error.issues) out[String(i.path[0]) as "current" | "next"] ??= i.message;
      return setErrors(out);
    }
    setErrors({});
    change.mutate(parsed.data, {
      onSuccess: () => {
        toast(hasPassword ? "Parola e schimbată." : "Parola e setată.");
        setKey((k) => k + 1);
      },
      onError: (err) =>
        err instanceof ApiError && err.data?.field ? setErrors({ [err.data.field]: err.message }) : toast.error(err.message),
    });
  };

  return (
    <form key={key} noValidate onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <h3 className="text-base font-medium text-ink sm:col-span-2">{hasPassword ? "Schimbă parola" : "Setează o parolă"}</h3>
      {hasPassword && (
        <TextField label="Parola de acum" name="current" type="password" autoComplete="current-password" error={errors.current} />
      )}
      <PasswordField label="Parola nouă" name="next" error={errors.next} />
      <div className="sm:col-span-2">
        <Button type="submit" variant="secondary" disabled={change.isPending}>
          {hasPassword ? "Schimbă parola" : "Setează parola"}
        </Button>
      </div>
    </form>
  );
}

/* ---------------------------------------------------------------- notificări și preferințe */

function Row({ title, detail, children }: { title: string; detail: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-5 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-body font-medium text-ink">{title}</p>
        <p className="mt-0.5 text-sm text-ink-2">{detail}</p>
      </div>
      <div className="shrink-0 pt-0.5">{children}</div>
    </div>
  );
}

const DROP_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: "Orice scădere" },
  { value: 0.05, label: "5%" },
  { value: 0.1, label: "10%" },
  { value: 0.2, label: "20%" },
];

function SettingsPanel({ only }: { only: "notificari" | "preferinte" }) {
  const { data: s } = useSettings();
  const save = useSaveSettings();
  const { data: telegram } = useTelegram();

  if (!s) return <div className={cn(card, "h-72 animate-pulse")} />;

  const put = (next: UserSettings) => save.mutate(next, { onError: () => toast.error("Nu am putut salva. Încearcă din nou.") });
  const notif = (patch: Partial<UserSettings["notifications"]>) =>
    put({ ...s, notifications: { ...s.notifications, ...patch } });
  const prefs = (patch: Partial<UserSettings["preferences"]>) => put({ ...s, preferences: { ...s.preferences, ...patch } });
  const quiet = s.notifications.quietHours;

  const toggleStore = (store: StoreCode) => {
    const has = s.preferences.stores.includes(store);
    if (has && s.preferences.stores.length === 1) {
      toast("Păstrează cel puțin un magazin în căutare.");
      return;
    }
    prefs({ stores: has ? s.preferences.stores.filter((x) => x !== store) : [...s.preferences.stores, store] });
  };

  return (
    <>
      {only === "notificari" && (
      <Section id="notificari" title="Notificări" lead="Unde și când primești alertele de preț.">
        <div className="divide-y divide-line">
          <div className="flex flex-col gap-3 pb-4">
            <div>
              <p id="channel-heading" className="text-body font-medium text-ink">
                Canalele alertelor noi
              </p>
              <p className="mt-0.5 text-sm text-ink-2">
                {s.notifications.channels.includes("telegram") && !telegram?.linked ? (
                  <>
                    {telegramNote(s.notifications.channels, telegram)}{" "}
                    <Link to="/alerte" className="text-link underline-offset-4 hover:underline">
                      Leagă Telegram din Alerte
                    </Link>
                  </>
                ) : (
                  "Email, Telegram sau amândouă. Le poți schimba la fiecare alertă."
                )}
              </p>
            </div>
            <div className="sm:w-80">
              <ChannelPicker
                value={s.notifications.channels}
                onChange={(channels) => notif({ channels })}
                labelledBy="channel-heading"
              />
            </div>
          </div>
          <Row title="Rezumat săptămânal" detail="Lunea dimineața: ce s-a ieftinit și ce reduceri au fost false.">
            <Switch
              label="Rezumat săptămânal"
              checked={s.notifications.weeklyDigest}
              onCheckedChange={(v) => notif({ weeklyDigest: v })}
            />
          </Row>
          <div className="py-4 last:pb-0">
            <Row title="Ore de liniște" detail="Alertele din intervalul ăsta vin dimineața, toate odată.">
              <Switch
                label="Ore de liniște"
                checked={quiet.enabled}
                onCheckedChange={(v) => notif({ quietHours: { ...quiet, enabled: v } })}
              />
            </Row>
            <AnimatePresence initial={false}>
              {quiet.enabled && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1, transition: { duration: dur.base, ease: ease.out } }}
                  exit={{ height: 0, opacity: 0, transition: { duration: dur.fast } }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-wrap items-end gap-3 pt-4">
                    <TimeField
                      label="De la"
                      value={quiet.from}
                      onCommit={(from) => notif({ quietHours: { ...quiet, from } })}
                    />
                    <TimeField label="Până la" value={quiet.to} onCommit={(to) => notif({ quietHours: { ...quiet, to } })} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </Section>
      )}

      {only === "preferinte" && (
      <Section id="preferinte" title="Preferințe" lead="Se aplică la căutare și la alertele noi.">
        <fieldset>
          <legend className="text-body font-medium text-ink">Magazine în căutare</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {LIVE_STORES.map((store) => {
              const on = s.preferences.stores.includes(store);
              return (
                <button
                  key={store}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleStore(store)}
                  className={cn(
                    "inline-flex h-11 items-center gap-2 rounded-full border px-4 text-body transition-[background-color,border-color,color,scale] duration-150 active:scale-[0.97]",
                    on
                      ? "border-link/60 bg-accent/15 text-ink"
                      : "border-line-strong text-ink-2 hover:border-ink/40 hover:text-ink",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn("h-2 w-2 rounded-full transition-colors duration-150", on ? "bg-link" : "bg-line-strong")}
                  />
                  {STORE_NAME[store]}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="mt-7">
          <legend className="text-body font-medium text-ink">Mărimile tale</legend>
          <p className="mt-0.5 text-sm text-ink-2">
            Le alegem dinainte când adaugi un produs cu mărimi și în filtrele căutării. Apasă din nou ca să ștergi una.
          </p>
          <div className="mt-3 flex flex-col gap-4">
            {SizeKind.options.map((kind) => {
              const current = s.preferences.sizes[kind];
              return (
                <div key={kind} role="radiogroup" aria-label={`Mărimea ta la ${SIZE_OPTIONS[kind].name.toLowerCase()}`}>
                  <p className="mb-2 text-sm text-ink-2">
                    {SIZE_OPTIONS[kind].name}
                    {current ? <span className="text-ink">: {current}</span> : ": nealeasă"}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {SIZE_OPTIONS[kind].sizes.map((size) => {
                      const on = current === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => prefs({ sizes: { ...s.preferences.sizes, [kind]: on ? null : size } })}
                          className={cn(
                            "inline-flex h-11 min-w-11 items-center justify-center rounded-xl border px-3 text-body tabular-nums transition-[background-color,border-color,color,scale,translate] duration-150 active:scale-[0.97] pointer-fine:hover:-translate-y-px",
                            on
                              ? "border-link/60 bg-accent/15 font-medium text-ink"
                              : "border-line-strong text-ink-2 hover:border-ink/40 hover:text-ink",
                          )}
                        >
                          {size}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="mt-7">
          <legend className="text-body font-medium text-ink">Pragul implicit al alertelor</legend>
          <p className="mt-0.5 text-sm text-ink-2">Cu cât trebuie să scadă prețul ca să te anunțăm. Îl poți schimba la fiecare alertă.</p>
          <div role="radiogroup" aria-label="Pragul implicit" className="mt-3 grid grid-cols-[1.7fr_1fr_1fr_1fr] gap-1 rounded-xl bg-surface-2 p-1 sm:inline-grid sm:grid-cols-[repeat(4,auto)]">
            {DROP_OPTIONS.map((o) => {
              const on = s.preferences.defaultMinDropPct === o.value;
              return (
                <button
                  key={o.label}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => prefs({ defaultMinDropPct: o.value })}
                  className={cn(
                    "relative h-10 whitespace-nowrap rounded-lg px-2 text-sm transition-colors duration-150 sm:px-4 sm:text-body",
                    on ? "text-ink" : "text-ink-2 hover:text-ink",
                  )}
                >
                  {on && (
                    <motion.span
                      layoutId="drop-pill"
                      className="absolute inset-0 rounded-lg bg-surface shadow-[0_1px_0_rgb(255_255_255/0.06)_inset,0_6px_16px_-8px_rgb(0_0_0/0.6)]"
                      transition={spring.punchy}
                    />
                  )}
                  <span className="relative">{o.label}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      </Section>
      )}
    </>
  );
}

function TimeField({ label, value, onCommit }: { label: string; value: string; onCommit: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm text-ink-2">
      {label}
      <input
        type="time"
        defaultValue={value}
        onBlur={(e) => e.target.value && e.target.value !== value && onCommit(e.target.value)}
        className={cn(inputClass, "w-32 tabular-nums [color-scheme:dark]")}
      />
    </label>
  );
}

/* ---------------------------------------------------------------- datele tale */

function DangerZone() {
  const [exporting, setExporting] = useState(false);

  const download = async () => {
    setExporting(true);
    try {
      const data = await api.exportData();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: "tagwatch-datele-mele.json" });
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Nu am putut pregăti fișierul. Încearcă din nou.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <Section id="date" title="Datele tale" lead="Le poți descărca oricând și poți închide contul.">
      <div className="divide-y divide-line">
        <Row title="Descarcă datele" detail="Un fișier JSON cu contul, produsele, istoricul prețurilor și alertele.">
          <Button variant="secondary" onClick={download} disabled={exporting}>
            <Download size={16} aria-hidden="true" />
            Descarcă
          </Button>
        </Row>
        <Row title="Șterge contul" detail="Ștergem contul, lista de produse și alertele. Nu se poate anula.">
          <DeleteAccount />
        </Row>
      </div>
    </Section>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const del = useDeleteAccount(() => navigate("/"));
  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <AlertDialog.Trigger asChild>
        <Button variant="ghost" className="text-critical hover:bg-critical/10 hover:text-critical">
          <Trash size={16} aria-hidden="true" />
          Șterge contul
        </Button>
      </AlertDialog.Trigger>
      <AnimatePresence>
        {open && (
          <AlertDialog.Portal forceMount>
            <AlertDialog.Overlay forceMount asChild>
              <motion.div
                className="fixed inset-0 z-40 bg-black/50"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: dur.base }}
              />
            </AlertDialog.Overlay>
            <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center p-4">
              <AlertDialog.Content forceMount asChild>
                <motion.div
                  initial={{ opacity: 0, scale: 0.92, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0, transition: spring.punchy }}
                  exit={{ opacity: 0, scale: 0.96, transition: { duration: dur.fast, ease: ease.in } }}
                  className="pointer-events-auto w-full max-w-sm rounded-lg border border-line bg-surface p-5 shadow-pop"
                >
                  <AlertDialog.Title className="text-base font-semibold text-ink">Ștergi contul?</AlertDialog.Title>
                  <AlertDialog.Description className="mt-1.5 text-sm text-ink-2">
                    Pierzi lista de produse, istoricul prețurilor și toate alertele. Nu se poate anula.
                  </AlertDialog.Description>
                  <div className="mt-5 flex justify-end gap-2">
                    <AlertDialog.Cancel asChild>
                      <Button variant="secondary">Păstrează contul</Button>
                    </AlertDialog.Cancel>
                    <Button
                      className="bg-critical text-white hover:bg-critical/90"
                      disabled={del.isPending}
                      onClick={() =>
                        del.mutate(undefined, {
                          onSuccess: () => {
                            setOpen(false);
                            toast("Contul e șters.");
                          },
                          onError: (e) => toast.error(e.message),
                        })
                      }
                    >
                      Șterge definitiv
                    </Button>
                  </div>
                </motion.div>
              </AlertDialog.Content>
            </div>
          </AlertDialog.Portal>
        )}
      </AnimatePresence>
    </AlertDialog.Root>
  );
}
