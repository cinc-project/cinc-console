import { cn } from "@/lib/utils";

export function initials(name: string): string {
  const parts = name.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : (parts[0]?.[1] ?? ""))).toUpperCase();
}

/** Decorative: the name is always beside it. */
export function Avatar({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full border border-primary/40 bg-primary/20 font-sans font-semibold text-link",
        large ? "h-11 w-11 text-base" : "h-7 w-7 text-[11px]",
      )}
    >
      {initials(name)}
    </span>
  );
}
