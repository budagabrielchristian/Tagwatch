import { Bell, BellRing } from "lucide-react";
import { motion, useAnimate } from "motion/react";
import { useEffect, useRef, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { bellRing, bellSquash } from "@/motion/presets";
import { spring } from "@/motion/tokens";

interface BellButtonProps extends Omit<ComponentProps<typeof motion.button>, "children"> {
  active: boolean;
  /** Se schimbă de fiecare dată când o alertă e salvată: clopoțelul sună scurt (acțiune secundară). */
  ringKey?: number;
  label: string;
}

/** Squash and stretch la apăsare, apoi revine cu spring. Ținta are 44px (Fitts). */
export function BellButton({ active, ringKey = 0, label, className, ...props }: BellButtonProps) {
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  const lastRing = useRef(ringKey);

  useEffect(() => {
    if (ringKey === lastRing.current || !scope.current) return;
    lastRing.current = ringKey;
    animate(scope.current, bellRing, bellRing.transition);
  }, [ringKey, animate, scope]);

  const Icon = active ? BellRing : Bell;
  return (
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      whileTap={bellSquash}
      transition={spring.bouncy}
      className={cn(
        "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md transition-colors duration-150",
        active ? "text-ink hover:bg-surface-2" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
        className,
      )}
      {...props}
    >
      <span ref={scope} className="inline-flex origin-top">
        <Icon size={18} strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
      </span>
    </motion.button>
  );
}
