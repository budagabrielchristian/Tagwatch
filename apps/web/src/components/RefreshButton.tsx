import { RefreshCw } from "lucide-react";
import { useAnimate } from "motion/react";
import { useEffect } from "react";
import { Button } from "./Button";
import { dur, ease } from "@/motion/tokens";

interface RefreshButtonProps {
  busy: boolean;
  onRefresh: () => void;
}

/**
 * Anticipation: iconița se rotește puțin înapoi înainte să pornească.
 * Spinner-ul e singurul loc cu mișcare liniară, pentru că se repetă.
 */
export function RefreshButton({ busy, onRefresh }: RefreshButtonProps) {
  const [scope, animate] = useAnimate<HTMLSpanElement>();

  useEffect(() => {
    if (!scope.current) return;
    if (!busy) {
      animate(scope.current, { rotate: 0 }, { duration: 0 });
      return;
    }
    let cancelled = false;
    (async () => {
      await animate(scope.current, { rotate: -24 }, { duration: dur.press, ease: ease.out });
      if (cancelled) return;
      animate(scope.current, { rotate: 336 }, { duration: 0.7, ease: "linear", repeat: Infinity });
    })();
    return () => {
      cancelled = true;
    };
  }, [busy, animate, scope]);

  return (
    <Button variant="secondary" onClick={onRefresh} disabled={busy} aria-busy={busy}>
      <span ref={scope} className="inline-flex">
        <RefreshCw size={16} strokeWidth={2} aria-hidden="true" />
      </span>
      {busy ? "Se verifică…" : "Verifică acum"}
    </Button>
  );
}
