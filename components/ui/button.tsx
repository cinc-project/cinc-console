import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes, Ref } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "link" | "danger-ghost";

const variants: Record<Variant, string> = {
  primary:
    "bg-primary text-primary-foreground hover:bg-primary-hover font-medium",
  secondary:
    "bg-surface-2 text-text border border-border hover:border-muted",
  danger: "bg-danger-strong text-white hover:brightness-110 font-medium",
  ghost: "text-muted hover:text-text hover:bg-surface-2",
  // Colored text without a box. Variants, not a className on "ghost": two
  // text colors on one element leave the winner to stylesheet order.
  link: "text-link hover:bg-surface-2 font-medium",
  "danger-ghost": "text-danger hover:bg-surface-2 font-medium",
};

/**
 * Button styling as a class string, for a `Link` that should look like a
 * button — wrapping a <button> in an <a> nests two interactive elements.
 */
export function buttonClass(variant: Variant = "primary", className?: string): string {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link",
    "disabled:cursor-not-allowed disabled:opacity-50",
    // A control that stays focusable so its tooltip can say why it's off.
    "aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
    variants[variant],
    className,
  );
}

export function Button({
  variant = "primary",
  className,
  ref,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  ref?: Ref<HTMLButtonElement>;
}) {
  return <button ref={ref} className={buttonClass(variant, className)} {...props} />;
}
