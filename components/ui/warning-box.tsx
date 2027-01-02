import type { ReactNode } from "react";

/** A warning with its icon, a bold first line, and what it means below. */
export function WarningBox({
  title,
  role,
  actions,
  children,
}: {
  title: ReactNode;
  /** "alert" or "status" when it appears in response to something. */
  role?: "alert" | "status";
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      role={role}
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-warn/60 bg-warn/10 px-3.5 py-3 text-sm text-text"
    >
      <div className="flex min-w-0 flex-1 basis-64 gap-3">
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="mt-px h-[18px] w-[18px] shrink-0 text-warn"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        >
          <path d="M8 2 1.5 13.5h13z" />
          <path d="M8 6.5v3.2M8 11.6v.1" strokeLinecap="round" />
        </svg>
        <div className="min-w-0 space-y-1 break-words">
          <p className="font-semibold">{title}</p>
          {children}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
