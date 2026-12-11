import { sizedImage } from "@tagwatch/shared";
import { useState, type ReactNode } from "react";
import { preconnect } from "react-dom";
import { cn } from "@/lib/cn";

/** Variantele de rezoluție, când fișierul urmează convenția `nume-640.webp` / `nume-1280.webp`. */
function srcSetFor(url: string): string | undefined {
  return url.endsWith("-640.webp")
    ? `${url} 640w, ${url.replace(/-640\.webp$/, "-1280.webp")} 1280w`
    : undefined;
}

/**
 * Poza unui produs. Demo-urile au poze proprii (`/demo/…`). La celelalte, poza vine direct de pe serverul
 * magazinului: nu o copiem, și nu-i trimitem magazinului pagina de unde vine cererea (`no-referrer`).
 * Dacă magazinul n-o dă (sau o blochează), rămâne rezerva: numele magazinului.
 */
export function ProductPhoto({
  src,
  fallback,
  className,
  sizes,
  large = false,
  eager = false,
}: {
  src: string | null | undefined;
  fallback: ReactNode;
  className?: string;
  sizes?: string;
  /** Pagina produsului: varianta mare a pozelor demo. */
  large?: boolean;
  /** Primele poze ale paginii: se cer imediat, cu prioritate, nu doar când ajung pe ecran. */
  eager?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) return <>{fallback}</>;
  const own = src.startsWith("/");
  const url = own ? (large ? src.replace(/-640\.webp$/, "-1280.webp") : src) : sizedImage(src, large ? 1000 : 600);
  // Conexiunea la serverul de poze al magazinului se deschide din timp (DNS, TLS); React o cere o singură dată pe host.
  if (eager && !own) {
    try {
      preconnect(new URL(url).origin);
    } catch {
      // adresă invalidă: o tratează `onError`
    }
  }
  return (
    <img
      // Pozele magazinelor: varianta micșorată, unde serverul lor o oferă (cardurile au sub 300 px).
      src={url}
      fetchPriority={eager ? "high" : "auto"}
      srcSet={own && !large ? srcSetFor(src) : undefined}
      sizes={own && !large ? sizes : undefined}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      data-source={own ? "stand-in" : "store"}
      onError={() => setFailed(src)}
      // Pozele magazinelor au de obicei fundal alb și produsul centrat: le arătăm întregi, pe alb, nu tăiate.
      className={cn("h-full w-full", own ? "object-cover" : "bg-white object-contain p-[6%]", className)}
    />
  );
}
