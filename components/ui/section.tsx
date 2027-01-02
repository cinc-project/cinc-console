import type { ReactNode } from "react";
import { Card } from "./card";

/** A card with a plain heading, an optional line under it, and its actions. */
export function Section({
  title,
  description,
  action,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card flush className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="space-y-0.5">
          <h2 className="text-base font-semibold text-text">{title}</h2>
          {description && <div className="text-sm text-muted">{description}</div>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}
