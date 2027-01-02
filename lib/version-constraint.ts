// Pure: does a cookbook version satisfy a constraint such as "~> 8.6"?

import { compareVersions } from "@/lib/cinc/fleet";

const CONSTRAINT = /^(=|~>|>=|<=|>|<)?\s*(\d+(?:\.\d+){0,2})$/;

/** Anything that isn't a constraint allows nothing, so a typo can't look fine. */
export function satisfies(version: string, constraint: string): boolean {
  const m = CONSTRAINT.exec(constraint.trim());
  if (!m) return false;
  const [, op = "=", bound] = m;
  const order = compareVersions(version, bound);
  switch (op) {
    case ">=":
      return order >= 0;
    case "<=":
      return order <= 0;
    case ">":
      return order > 0;
    case "<":
      return order < 0;
    case "~>": {
      // "~> 8.6" stays below 9; "~> 8.6.1" stays below 8.7.
      const parts = bound.split(".").map(Number);
      const fixed = parts.length === 1 ? parts : parts.slice(0, -1);
      const next = [...fixed.slice(0, -1), fixed[fixed.length - 1] + 1].join(".");
      return order >= 0 && compareVersions(version, next) < 0;
    }
    default:
      return order === 0;
  }
}
