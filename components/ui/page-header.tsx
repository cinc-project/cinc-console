import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ObjectTile } from "./object-icon";

/** The one top-of-page header: what kind of thing this is, its name, a line about it, and its actions. */
export function PageHeader({
  title, description, actions, titleClassName, kind, leading, count,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  titleClassName?: string;
  /** Shows that kind's icon. */
  kind?: string;
  /** In place of the kind's icon, e.g. a person's avatar. */
  leading?: ReactNode;
  count?: number;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 pb-1">
      <div className="flex min-w-0 items-center gap-3.5">
        {leading ?? (kind && <ObjectTile kind={kind} />)}
        <div className="min-w-0 space-y-0.5">
          <h1 className={cn("text-2xl font-semibold leading-8 tracking-tight text-text", titleClassName)}>
            {title}
            {count !== undefined && <span className="ml-2 font-sans text-lg font-normal tabular-nums text-muted">{count}</span>}
          </h1>
          {description && <div className="max-w-2xl text-sm text-muted">{description}</div>}
        </div>
      </div>
      {actions && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
