// Pure: put one person's edit onto the object as it is on the server now.

import { encryptionOf } from "./encrypted";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Key order doesn't matter in an object, so it isn't a change here either. */
function canonical(v: unknown): string | undefined {
  return JSON.stringify(v, (_key, value: unknown) =>
    isRecord(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  );
}

const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);

/** Arrays and encrypted values are replaced whole: half of each is neither. */
const mergeable = (v: unknown): v is Record<string, unknown> =>
  isRecord(v) && encryptionOf(v) === null;

export type MergedEdit =
  | { value: Record<string, unknown> }
  /** Dotted path of a field that both sides changed differently. */
  | { conflict: string };

/**
 * A three-way merge. `loaded` is what the user started from and `edited` what
 * they made of it; only the difference lands on `current`. A missing key reads
 * as undefined, so adding and removing keys work the same way as changing them.
 */
export function mergeEdit(
  loaded: Record<string, unknown>,
  edited: Record<string, unknown>,
  current: Record<string, unknown>,
  path = "",
): MergedEdit {
  const out: [string, unknown][] = [];
  const keys = new Set([...Object.keys(current), ...Object.keys(edited)]);
  for (const key of keys) {
    const own = (o: Record<string, unknown>) => (Object.hasOwn(o, key) ? o[key] : undefined);
    const [was, mine, theirs] = [own(loaded), own(edited), own(current)];
    const at = path ? `${path}.${key}` : key;
    let value: unknown;
    if (same(was, mine)) value = theirs;
    else if (same(was, theirs) || same(mine, theirs)) value = mine;
    else if (mergeable(mine) && mergeable(theirs) && (was === undefined || mergeable(was))) {
      const merged = mergeEdit(was ?? {}, mine, theirs, at);
      if ("conflict" in merged) return merged;
      value = merged.value;
    } else return { conflict: at };
    if (value !== undefined) out.push([key, value]);
  }
  return { value: Object.fromEntries(out) };
}
