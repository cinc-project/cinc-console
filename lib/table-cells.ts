import type { ReactNode } from "react";

/** A ResourceTable column's cells; anything empty is left for the table's "—". */
export function cellsFrom(names: string[], cell: (name: string) => ReactNode): Record<string, ReactNode> {
  return Object.fromEntries(
    names.map((name) => {
      const value = cell(name);
      return [name, value || value === 0 ? value : null];
    }),
  );
}
