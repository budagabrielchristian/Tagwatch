import { useAnimate } from "motion/react";
import { Switch as RadixSwitch } from "radix-ui";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { dur, ease, spring } from "@/motion/tokens";

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
}

/**
 * Squash and stretch: butonul se alungește în direcția mișcării, apoi revine la cerc.
 * Interruptible: o nouă apăsare pornește spring-ul din poziția curentă, fără salt.
 */
export function Switch({ checked, onCheckedChange, label }: SwitchProps) {
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  const first = useRef(true);

  useEffect(() => {
    if (!scope.current) return;
    const x = checked ? 20 : 0;
    if (first.current) {
      first.current = false;
      animate(scope.current, { x }, { duration: 0 });
      return;
    }
    animate(scope.current, { x }, spring.snappy);
    animate(scope.current, { scaleX: [1, 1.3, 1] }, { duration: dur.base, ease: ease.out });
  }, [checked, animate, scope]);

  return (
    <RadixSwitch.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={label}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-[3px]",
        "transition-colors duration-150 ease-out",
        checked ? "bg-ink" : "bg-line-strong",
      )}
    >
      {/* Ținta reală e mai mare decât desenul (Fitts). */}
      <span className="absolute -inset-2" aria-hidden="true" />
      <RadixSwitch.Thumb asChild>
        <span
          ref={scope}
          className="block h-[22px] w-[22px] rounded-full bg-surface shadow-card"
          style={{ transformOrigin: checked ? "right center" : "left center" }}
        />
      </RadixSwitch.Thumb>
    </RadixSwitch.Root>
  );
}
