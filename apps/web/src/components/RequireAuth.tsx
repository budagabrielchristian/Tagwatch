import { useEffect, useRef, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router";
import { useMe } from "@/api/auth";

/**
 * Duce o singură dată la `to` când `when` devine adevărat.
 * Un <Navigate> randat în tranziția dintre pagini s-ar executa la fiecare randare a paginii care pleacă.
 */
export function useRedirectOnce(when: boolean, to: string) {
  const navigate = useNavigate();
  const done = useRef(false);
  useEffect(() => {
    if (!when || done.current) return;
    done.current = true;
    navigate(to, { replace: true });
  }, [when, to, navigate]);
}

/** Paginile contului: fără sesiune ducem la conectare și ne întoarcem aici după. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { data: me, isPending } = useMe();
  const location = useLocation();
  const missing = !isPending && !me;
  useRedirectOnce(missing, `/conectare?next=${encodeURIComponent(location.pathname + location.search)}`);
  if (isPending || !me) return <div className="min-h-[60vh]" aria-busy="true" />;
  return children;
}
