import { ForgotPasswordInput, LIVE_STORES, LoginInput, RegisterInput, ResetPasswordInput } from "@tagwatch/shared";
import { motion } from "motion/react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useRedirectOnce } from "@/components/RequireAuth";
import { toast } from "sonner";
import { useDemoLogin, useForgotPassword, useLogin, useMe, useRegister, useResetPassword } from "@/api/auth";
import { ApiError } from "@/api/client";
import { Button } from "@/components/Button";
import { FieldLayer } from "@/components/FieldLayer";
import { PasswordField } from "@/components/PasswordField";
import { TextField } from "@/components/TextField";
import { heroRise } from "@/motion/presets";

type Errors = Partial<Record<"name" | "email" | "password" | "token" | "form", string>>;

/** Unde ne întoarcem după conectare. Doar căi din aplicație, ca linkul să nu poată trimite în altă parte. */
export function safeNext(raw: string | null) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
}

function zodErrors(error: { issues: { path: PropertyKey[]; message: string }[] }): Errors {
  const out: Errors = {};
  for (const i of error.issues) {
    const k = String(i.path[0]) as keyof Errors;
    out[k] ??= i.message;
  }
  return out;
}

function apiErrors(e: unknown): Errors {
  if (e instanceof ApiError && e.data?.field) return { [e.data.field]: e.message } as Errors;
  return { form: e instanceof Error ? e.message : "Ceva n-a mers. Încearcă din nou." };
}

function AuthFrame({ title, lead, children, footer }: { title: string; lead: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-5xl items-stretch gap-6 lg:grid-cols-[1fr_26rem]">
      <section className="hero-field relative hidden overflow-hidden rounded-[28px] p-10 lg:flex lg:flex-col lg:justify-end">
        <FieldLayer />
        <p className="max-w-[22ch] font-display text-[2.5rem] leading-[1.05] tracking-[-0.04em] text-ink">
          Tu alegi produsul, noi stăm cu ochii pe preț
        </p>
        <ul className="mt-6 flex flex-col gap-2 text-body text-ink/80">
          <li>Lipești linkul de la oricare dintre cele {LIVE_STORES.length} de magazine și îl urmărim de azi</li>
          <li>Vezi cât a costat în fiecare zi, nu doar prețul tăiat de pe etichetă</li>
          <li>Primești un mesaj când scade sub cât vrei tu</li>
        </ul>
      </section>
      <motion.section
        variants={heroRise}
        custom={0}
        initial="hidden"
        animate="shown"
        className="rounded-[28px] border border-line bg-surface p-6 sm:p-8"
      >
        <h1 className="text-[2rem] leading-tight tracking-[-0.035em] text-ink">{title}</h1>
        <p className="mt-2 text-base text-ink-2">{lead}</p>
        <div className="mt-7">{children}</div>
        <div className="mt-6 border-t border-line pt-5 text-body text-ink-2">{footer}</div>
      </motion.section>
    </div>
  );
}

function DemoButton({ next }: { next: string }) {
  const demo = useDemoLogin();
  const navigate = useNavigate();
  return (
    <Button
      variant="secondary"
      className="w-full"
      disabled={demo.isPending}
      onClick={() =>
        demo.mutate(undefined, {
          onSuccess: (u) => {
            toast(`Ești conectat în ${u.name}`);
            navigate(next, { replace: true });
          },
          onError: (e) => toast.error(e.message),
        })
      }
    >
      Intră în contul demo
    </Button>
  );
}

export function Login() {
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const { data: me } = useMe();
  const login = useLogin();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Errors>({});

  useRedirectOnce(Boolean(me), next);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const parsed = LoginInput.safeParse({ email: form.get("email"), password: form.get("password") });
    if (!parsed.success) return setErrors(zodErrors(parsed.error));
    setErrors({});
    login.mutate(parsed.data, {
      onSuccess: (u) => {
        toast(`Bine ai revenit, ${u.name}`);
        navigate(next, { replace: true });
      },
      onError: (err) => setErrors(apiErrors(err)),
    });
  };

  return (
    <AuthFrame
      title="Intră în cont"
      lead="Căutarea și alertele sunt în contul tău."
      footer={
        <>
          Nu ai cont?{" "}
          <Link to={`/cont-nou${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-link underline-offset-4 hover:underline">
            Creează unul gratuit
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField label="Email" name="email" type="email" autoComplete="email" inputMode="email" error={errors.email} required />
        <TextField label="Parola" name="password" type="password" autoComplete="current-password" error={errors.password} required />
        <Link to="/resetare-parola" className="-mt-1 self-start text-sm font-medium text-link underline-offset-4 hover:underline">
          Ai uitat parola?
        </Link>
        {errors.form && (
          <p role="alert" className="rounded-lg bg-critical/10 px-3 py-2.5 text-sm text-ink">
            {errors.form}
          </p>
        )}
        <Button type="submit" size="lg" className="mt-1 w-full" disabled={login.isPending}>
          {login.isPending ? "Se verifică…" : "Intră în cont"}
        </Button>
      </form>
      <div className="my-5 flex items-center gap-3 text-sm text-ink-2" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        sau
        <span className="h-px flex-1 bg-line" />
      </div>
      <DemoButton next={next} />
    </AuthFrame>
  );
}

export function Register() {
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const { data: me } = useMe();
  const register = useRegister();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Errors>({});

  useRedirectOnce(Boolean(me), next);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const parsed = RegisterInput.safeParse({
      name: form.get("name"),
      email: form.get("email"),
      password: form.get("password"),
    });
    if (!parsed.success) return setErrors(zodErrors(parsed.error));
    setErrors({});
    register.mutate(parsed.data, {
      onSuccess: (u) => {
        toast(`Contul e gata, ${u.name}`, { description: "Caută primul produs pe care vrei să-l urmărești." });
        navigate(next, { replace: true });
      },
      onError: (err) => setErrors(apiErrors(err)),
    });
  };

  return (
    <AuthFrame
      title="Creează-ți contul"
      lead="Cu un cont cauți produse, le urmărești prețul și primești alerte."
      footer={
        <>
          Ai deja cont?{" "}
          <Link to={`/conectare${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-link underline-offset-4 hover:underline">
            Intră în cont
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField label="Nume" name="name" autoComplete="name" error={errors.name} required />
        <TextField label="Email" name="email" type="email" autoComplete="email" inputMode="email" error={errors.email} required />
        <PasswordField label="Parola" name="password" error={errors.password} />
        {errors.form && (
          <p role="alert" className="rounded-lg bg-critical/10 px-3 py-2.5 text-sm text-ink">
            {errors.form}
          </p>
        )}
        <Button type="submit" size="lg" className="mt-1 w-full" disabled={register.isPending}>
          {register.isPending ? "Se creează…" : "Creează contul"}
        </Button>
      </form>
    </AuthFrame>
  );
}

const backToLogin = (
  <>
    Ți-ai amintit parola?{" "}
    <Link to="/conectare" className="font-medium text-link underline-offset-4 hover:underline">
      Intră în cont
    </Link>
  </>
);

function FormError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="rounded-lg bg-critical/10 px-3 py-2.5 text-sm text-ink">
      {message}
    </p>
  ) : null;
}

/**
 * „Ai uitat parola?”. Fără token: cere emailul și trimite linkul (`/auth/forgot`). Cu tokenul din email
 * (`/resetare-parola?token=…`): cere parola nouă (`/auth/reset`), iar serverul deschide sesiunea.
 */
export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token");
  return token ? <NewPassword token={token} /> : <RequestLink />;
}

function RequestLink() {
  const forgot = useForgotPassword();
  const [errors, setErrors] = useState<Errors>({});
  const [sentTo, setSentTo] = useState<string | null>(null);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = ForgotPasswordInput.safeParse({ email: new FormData(e.currentTarget).get("email") });
    if (!parsed.success) return setErrors(zodErrors(parsed.error));
    setErrors({});
    forgot.mutate(parsed.data, {
      onSuccess: () => setSentTo(parsed.data.email),
      onError: (err) => setErrors(apiErrors(err)),
    });
  };

  if (sentTo) {
    return (
      <AuthFrame title="Verifică emailul" lead={`Dacă ${sentTo} are cont la Tagwatch, ți-am trimis un link pentru o parolă nouă.`} footer={backToLogin}>
        <div className="flex flex-col gap-4 text-body text-ink-2">
          <p>Linkul merge o oră și o singură dată. Dacă nu-l vezi în câteva minute, uită-te și în Spam.</p>
          {import.meta.env.MODE === "mock" && <p>În modul demo nu trimitem emailuri: linkul e în consola browserului.</p>}
          <Button variant="secondary" className="w-full" onClick={() => setSentTo(null)}>
            Încearcă alt email
          </Button>
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Ai uitat parola?" lead="Scrie emailul contului și îți trimitem un link pentru o parolă nouă." footer={backToLogin}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField label="Email" name="email" type="email" autoComplete="email" inputMode="email" error={errors.email} required />
        <FormError message={errors.form} />
        <Button type="submit" size="lg" className="mt-1 w-full" disabled={forgot.isPending}>
          {forgot.isPending ? "Se trimite…" : "Trimite linkul"}
        </Button>
      </form>
    </AuthFrame>
  );
}

function NewPassword({ token }: { token: string }) {
  const reset = useResetPassword();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Errors>({});

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = ResetPasswordInput.safeParse({ token, password: new FormData(e.currentTarget).get("password") });
    if (!parsed.success) return setErrors(zodErrors(parsed.error));
    setErrors({});
    reset.mutate(parsed.data, {
      onSuccess: (u) => {
        toast(`Parola e schimbată, ${u.name}`, { description: "Te-am conectat. Celelalte sesiuni s-au închis." });
        navigate("/", { replace: true });
      },
      onError: (err) => setErrors(apiErrors(err)),
    });
  };

  // Un token stricat sau expirat nu se repară cu altă parolă: trimitem după un link nou.
  if (errors.token) {
    return (
      <AuthFrame title="Linkul nu mai merge" lead="Linkul a expirat sau a fost deja folosit. Cere unul nou; merge o oră." footer={backToLogin}>
        <Button size="lg" className="w-full" onClick={() => navigate("/resetare-parola", { replace: true })}>
          Cere alt link
        </Button>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Alege o parolă nouă" lead="După ce o salvezi, te conectăm și închidem celelalte sesiuni." footer={backToLogin}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <PasswordField label="Parola nouă" name="password" error={errors.password} />
        <FormError message={errors.form} />
        <Button type="submit" size="lg" className="mt-1 w-full" disabled={reset.isPending}>
          {reset.isPending ? "Se salvează…" : "Salvează parola"}
        </Button>
      </form>
    </AuthFrame>
  );
}
