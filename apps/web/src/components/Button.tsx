import { motion, type HTMLMotionProps } from "motion/react";
import { cn } from "@/lib/cn";
import { pressTap } from "@/motion/presets";

type Variant = "primary" | "secondary" | "ghost";
type Size = "md" | "lg";

const base =
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium " +
  "transition-[background-color,color,box-shadow,border-color,translate] duration-[120ms] ease-out " +
  "hover:duration-150 pointer-fine:hover:-translate-y-px " +
  "disabled:pointer-events-none disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:bg-[color-mix(in_srgb,var(--c-accent)_86%,var(--c-ink))]",
  secondary: "border border-line-strong bg-surface text-ink hover:border-ink/40 hover:bg-surface-2",
  ghost: "text-ink-2 hover:bg-surface-2 hover:text-ink",
};

/** Fitts: ținta are cel puțin 44px înălțime. */
const sizes: Record<Size, string> = {
  md: "h-11 px-4 text-body",
  lg: "h-12 px-5 text-base",
};

export interface ButtonProps extends HTMLMotionProps<"button"> {
  variant?: Variant;
  size?: Size;
}

export function Button({ variant = "primary", size = "md", className, type = "button", ...props }: ButtonProps) {
  return (
    <motion.button
      type={type}
      whileTap={pressTap}
      className={cn(base, variants[variant], sizes[size], className)}
      {...props}
    />
  );
}

/** Un link care arată ca un buton (de exemplu, spre o pagină din afară). */
export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: HTMLMotionProps<"a"> & { variant?: Variant; size?: Size }) {
  return <motion.a whileTap={pressTap} className={cn(base, variants[variant], sizes[size], className)} {...props} />;
}

export interface IconButtonProps extends HTMLMotionProps<"button"> {
  /** Eticheta accesibilă: butoanele cu iconiță au nevoie de un nume. */
  label: string;
}

export function IconButton({ label, className, type = "button", children, ...props }: IconButtonProps) {
  return (
    <motion.button
      type={type}
      aria-label={label}
      title={label}
      whileTap={pressTap}
      className={cn(
        "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-2",
        "transition-[background-color,color] duration-150 ease-out hover:bg-surface-2 hover:text-ink",
        className,
      )}
      {...props}
    >
      {children}
    </motion.button>
  );
}
