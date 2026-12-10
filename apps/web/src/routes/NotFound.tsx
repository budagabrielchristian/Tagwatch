import { Link } from "react-router";

export function NotFound() {
  return (
    <div className="rounded-[20px] border border-line bg-surface p-10 text-center">
      <h1 className="text-lg font-semibold text-ink">Pagina nu există</h1>
      <p className="mt-1 text-sm text-ink-2">Linkul poate fi greșit sau produsul a fost șters.</p>
      <Link to="/" className="mt-4 inline-block text-sm font-medium text-ink underline underline-offset-4">
        Înapoi la produse
      </Link>
    </div>
  );
}
