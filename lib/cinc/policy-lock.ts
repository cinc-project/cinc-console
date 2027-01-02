// Pure Policyfile lock logic: parse one revision's body, and compare two. No
// I/O and no `server-only` import, like fleet.ts, so it's easy to unit test.

import { compareVersions } from "./fleet";

export type LockedCookbook = {
  name: string;
  version: string | null;
  /** Content hash. Two locks can hold one version with different contents. */
  identifier: string | null;
  source: string;
};

export type AttributeLevel = "default" | "override";
export type LockedAttribute = { path: string; level: AttributeLevel; value: unknown };

export type PolicyLock = {
  runList: string[];
  namedRunLists: { name: string; items: string[] }[];
  cookbooks: LockedCookbook[];
  attributes: LockedAttribute[];
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

function strings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** Where a locked cookbook came from, in a few words. */
export function describeSource(lock: Record<string, unknown>): string {
  const options = isRecord(lock.source_options) ? lock.source_options : {};
  const scm = isRecord(lock.scm_info) ? lock.scm_info : {};
  if (str(options.git)) {
    const revision = str(options.revision);
    return revision ? `git ${revision.slice(0, 7)}` : "git";
  }
  const artifactServer = str(options.artifactserver);
  if (artifactServer) {
    const host = hostOf(artifactServer);
    return host.startsWith("supermarket.") ? "Supermarket" : host;
  }
  if (str(options.chef_server) || str(options.chef_server_artifact)) return "Cinc server";
  const revision = str(scm.revision);
  if (revision) {
    const dirty = scm.working_tree_clean === false ? ", with uncommitted changes" : "";
    return `git ${revision.slice(0, 7)}${dirty}`;
  }
  if (str(options.path) || str(lock.source)) return "Local path";
  return "Not recorded";
}

/**
 * Every leaf of an attribute tree with its dotted path. Arrays and empty
 * objects are leaves: an attribute is replaced whole, never by index.
 */
export function flattenAttributes(tree: unknown, level: AttributeLevel): LockedAttribute[] {
  const out: LockedAttribute[] = [];
  function walk(value: unknown, path: string) {
    if (isRecord(value) && Object.keys(value).length > 0) {
      for (const [k, v] of Object.entries(value)) {
        // A key holding a dot is quoted, so it can't read as two levels.
        const key = k.includes(".") || k === "" ? JSON.stringify(k) : k;
        walk(v, path ? `${path}.${key}` : key);
      }
    } else if (path) {
      out.push({ path, level, value });
    }
  }
  walk(tree, "");
  return out;
}

/** A `/policies/NAME/revisions/REV` body. Anything missing reads as empty. */
export function parsePolicyLock(data: unknown): PolicyLock {
  const lock = isRecord(data) ? data : {};
  const cookbooks = isRecord(lock.cookbook_locks) ? lock.cookbook_locks : {};
  const named = isRecord(lock.named_run_lists) ? lock.named_run_lists : {};
  return {
    runList: strings(lock.run_list),
    namedRunLists: Object.entries(named)
      .map(([name, items]) => ({ name, items: strings(items) })),
    cookbooks: Object.entries(cookbooks)
      .map(([name, value]) => {
        const c = isRecord(value) ? value : {};
        return {
          name,
          version: str(c.version),
          identifier: str(c.identifier),
          source: describeSource(c),
        };
      }),
    attributes: [
      ...flattenAttributes(lock.default_attributes, "default"),
      ...flattenAttributes(lock.override_attributes, "override"),
    ],
  };
}

export type CookbookChangeKind = "upgraded" | "downgraded" | "added" | "removed" | "content";
export type CookbookChange = {
  name: string;
  kind: CookbookChangeKind;
  from: LockedCookbook | null;
  to: LockedCookbook | null;
};

export type RunListLine = { item: string; change: "same" | "added" | "removed" };
export type RunListChange = {
  /** null for the main run list. */
  name: string | null;
  lines: RunListLine[];
};

export type AttributeChange = {
  path: string;
  level: AttributeLevel;
  kind: "changed" | "added" | "removed";
  from: unknown;
  to: unknown;
};

export type LockComparison = {
  cookbooks: CookbookChange[];
  unchangedCookbooks: number;
  /** Only the run lists that differ. */
  runLists: RunListChange[];
  attributes: AttributeChange[];
  identical: boolean;
};

function cookbookChange(
  name: string,
  from: LockedCookbook | null,
  to: LockedCookbook | null,
): CookbookChange | null {
  if (!from) return { name, kind: "added", from, to };
  if (!to) return { name, kind: "removed", from, to };
  if (from.version !== to.version) {
    const order = compareVersions(from.version ?? "0", to.version ?? "0");
    // Equal by number but spelled differently ("1.0" and "1.0.0").
    if (order === 0) return { name, kind: "content", from, to };
    return { name, kind: order < 0 ? "upgraded" : "downgraded", from, to };
  }
  return from.identifier === to.identifier ? null : { name, kind: "content", from, to };
}

/** An ordered diff (longest common subsequence): a moved entry is removed and added. */
export function diffRunList(from: string[], to: string[]): RunListLine[] {
  // common[i][j]: how many entries from.slice(i) and to.slice(j) share, in order.
  const common = [new Array<number>(to.length + 1).fill(0)];
  for (const item of from.toReversed()) {
    const [next] = common;
    const row = [0];
    for (let j = to.length - 1; j >= 0; j--) {
      row.unshift(item === to[j] ? next[j + 1] + 1 : Math.max(next[j], row[0]));
    }
    common.unshift(row);
  }
  const out: RunListLine[] = [];
  let i = 0;
  let j = 0;
  while (i < from.length || j < to.length) {
    if (i < from.length && j < to.length && from[i] === to[j]) {
      out.push({ item: from[i], change: "same" });
      i++;
      j++;
    } else if (j >= to.length || (i < from.length && common[i + 1][j] >= common[i][j + 1])) {
      out.push({ item: from[i++], change: "removed" });
    } else {
      out.push({ item: to[j++], change: "added" });
    }
  }
  return out;
}

/** Key order doesn't matter in an attribute, so neither does it here. */
function canonical(v: unknown): string {
  return JSON.stringify(v, (_k, value: unknown) =>
    isRecord(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  );
}

/** `a` in its own order, then whatever only `b` has. */
function union(a: Iterable<string>, b: Iterable<string>): string[] {
  return [...new Set([...a, ...b])];
}

/** What differs between two flattened attribute trees. */
export function compareAttributes(
  from: LockedAttribute[],
  to: LockedAttribute[],
): AttributeChange[] {
  const key = (a: LockedAttribute) => `${a.path}\n${a.level}`;
  const fromAttrs = new Map(from.map((a) => [key(a), a]));
  const toAttrs = new Map(to.map((a) => [key(a), a]));
  const attributes: AttributeChange[] = [];
  for (const k of union(fromAttrs.keys(), toAttrs.keys())) {
    const a = fromAttrs.get(k);
    const b = toAttrs.get(k);
    const { path, level } = (a ?? b) as LockedAttribute;
    if (!a) attributes.push({ path, level, kind: "added", from: undefined, to: b?.value });
    else if (!b) attributes.push({ path, level, kind: "removed", from: a.value, to: undefined });
    else if (canonical(a.value) !== canonical(b.value))
      attributes.push({ path, level, kind: "changed", from: a.value, to: b.value });
  }
  return attributes;
}

export function compareLocks(from: PolicyLock, to: PolicyLock): LockComparison {
  const fromBooks = new Map(from.cookbooks.map((c) => [c.name, c]));
  const toBooks = new Map(to.cookbooks.map((c) => [c.name, c]));
  const names = union(fromBooks.keys(), toBooks.keys());
  const cookbooks = names
    .map((n) => cookbookChange(n, fromBooks.get(n) ?? null, toBooks.get(n) ?? null))
    .filter((c): c is CookbookChange => c !== null);

  const fromNamed = new Map(from.namedRunLists.map((r) => [r.name, r.items]));
  const toNamed = new Map(to.namedRunLists.map((r) => [r.name, r.items]));
  const runLists: RunListChange[] = [
    { name: null, lines: diffRunList(from.runList, to.runList) },
    ...union(fromNamed.keys(), toNamed.keys()).map((name) => ({
      name,
      lines: diffRunList(fromNamed.get(name) ?? [], toNamed.get(name) ?? []),
    })),
  ].filter((r) => r.lines.some((l) => l.change !== "same"));

  const attributes = compareAttributes(from.attributes, to.attributes);

  return {
    cookbooks,
    unchangedCookbooks: names.length - cookbooks.length,
    runLists,
    attributes,
    identical: cookbooks.length + runLists.length + attributes.length === 0,
  };
}

function plural(n: number, one: string): string {
  return `${n} ${one}${n === 1 ? "" : "s"}`;
}

function sentence(parts: string[]): string {
  if (parts.length < 2) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** "3 cookbook version changes, 1 cookbook … and 2 attribute changes." */
export function summarizeComparison(c: LockComparison): string {
  if (c.identical) return "No differences in cookbooks, run lists or attributes.";
  const content = c.cookbooks.filter((b) => b.kind === "content").length;
  const added = c.cookbooks.filter((b) => b.kind === "added").length;
  const removed = c.cookbooks.filter((b) => b.kind === "removed").length;
  const versions = c.cookbooks.length - content - added - removed;
  return `${sentence(
    [
      versions && plural(versions, "cookbook version change"),
      added && `${plural(added, "cookbook")} added`,
      removed && `${plural(removed, "cookbook")} removed`,
      content && `${plural(content, "cookbook")} with the same version but different content`,
      c.runLists.length && plural(c.runLists.length, "run list change"),
      c.attributes.length && plural(c.attributes.length, "attribute change"),
    ].filter((p): p is string => Boolean(p)),
  )}.`;
}
