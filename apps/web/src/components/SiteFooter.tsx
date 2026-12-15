import { LIVE_STORES } from "@tagwatch/shared";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import { Logo } from "./Logo";

/**
 * Josul paginii: ce e site-ul și o legătură spre magazine. Paginile sunt deja în meniul de sus. Lista magazinelor stă pe `/magazine`,
 * nu aici: 27 de nume făceau subsolul prea încărcat.
 */
export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 pb-8 pt-12 sm:px-6 md:grid-cols-2 md:gap-12">
        <div className="flex max-w-[34ch] flex-col gap-4">
          <Link to="/" aria-label="Tagwatch, pagina principală" className="w-fit rounded-md">
            <Logo />
          </Link>
          <p className="text-body leading-6 text-ink-2">
            Urmărim prețul zilnic și îți spunem dacă o reducere e reală: o comparăm cu cel mai mic preț din cele 30 de
            zile de dinainte.
          </p>
        </div>

        <section aria-labelledby="footer-stores" className="flex max-w-[34ch] flex-col gap-3">
          <h2 id="footer-stores" className="text-meta text-ink">
            Magazine
          </h2>
          <p className="text-body leading-6 text-ink-2">
            Citim prețurile din {LIVE_STORES.length} de magazine și vedem, pentru fiecare, cât de reale îi sunt reducerile.
          </p>
          <Link to="/magazine" className="inline-flex w-fit items-center gap-1.5 text-body text-link underline-offset-4 hover:underline">
            Vezi magazinele
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      </div>

      <div className="mx-auto max-w-7xl border-t border-line px-4 py-5 text-meta text-ink-2 sm:px-6">
        <p>© {new Date().getFullYear()} Tagwatch</p>
      </div>
    </footer>
  );
}
