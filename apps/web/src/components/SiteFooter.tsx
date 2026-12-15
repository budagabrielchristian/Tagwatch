import { LIVE_STORES } from "@tagwatch/shared";
import { Link } from "react-router";
import { Logo } from "./Logo";
import { STORE_NAME } from "./StoreChip";

/** Numele magazinelor citite acum, în ordine alfabetică. Fără logo-uri: nu avem acordul magazinelor pentru mărcile lor. */
const NAMES = LIVE_STORES.map((s) => STORE_NAME[s]).sort((a, b) => a.localeCompare(b, "ro"));

const PAGES = [
  { to: "/cautare", label: "Caută un produs" },
  { to: "/produse", label: "Produsele mele" },
  { to: "/alerte", label: "Alerte de preț" },
  { to: "/stare-produse", label: "Nou, resigilat, recondiționat" },
] as const;

const link = "text-body text-ink-2 transition-colors duration-150 hover:text-ink";

/** Josul paginii: ce e site-ul, paginile principale și magazinele citite acum. */
export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 pb-8 pt-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.1fr_0.8fr_1.6fr] lg:gap-12">
        <div className="flex max-w-[34ch] flex-col gap-4">
          <Link to="/" aria-label="Tagwatch, pagina principală" className="w-fit rounded-md">
            <Logo />
          </Link>
          <p className="text-body leading-6 text-ink-2">
            Urmărim prețul zilnic și îți spunem dacă o reducere e reală: o comparăm cu cel mai mic preț din cele 30 de
            zile de dinainte.
          </p>
        </div>

        <nav aria-labelledby="footer-pages" className="flex flex-col gap-3">
          <h2 id="footer-pages" className="text-meta text-ink">
            Pagini
          </h2>
          <ul className="flex flex-col gap-2.5">
            {PAGES.map((p) => (
              <li key={p.to}>
                <Link to={p.to} className={link}>
                  {p.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <section aria-labelledby="footer-stores" className="flex flex-col gap-3 md:col-span-2 lg:col-span-1">
          <h2 id="footer-stores" className="text-meta text-ink">
            Citim prețurile din {NAMES.length} de magazine
          </h2>
          <ul className="columns-2 gap-6 sm:columns-3">
            {NAMES.map((name) => (
              <li key={name} className="mb-2 break-inside-avoid text-body text-ink-2">
                {name}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mx-auto flex max-w-7xl flex-col gap-2 border-t border-line px-4 py-5 text-meta text-ink-2 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>© {new Date().getFullYear()} Tagwatch</p>
        <p>Fără linkuri afiliate și fără comisioane de la magazine</p>
      </div>
    </footer>
  );
}
