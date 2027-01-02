// Pure: changing many nodes at once. Shared by the server action, which changes
// them, and the Nodes page, which asks for it and reports what happened.

import type { ClientKeptReason } from "./node-delete";
import { count, list } from "./wording";

export type BulkOperation =
  | { kind: "delete"; alsoClients: boolean }
  | { kind: "add-tag"; tag: string }
  | { kind: "remove-tag"; tag: string }
  | { kind: "move"; environment: string };

/** `unchanged` already was as asked; `policy` nodes ignore an environment. */
export type BulkResult = { name: string } & (
  | { done: true }
  | { unchanged: true }
  | { skipped: "policy" }
  | { clientKept: ClientKeptReason }
  | { error: string }
);

/** Nodes per request, so a long job reports progress and none runs too long. */
export const BULK_BATCH = 25;

const MAX_TAG = 200;

/** Why a tag can't be used, or null. */
export function tagError(raw: string): string | null {
  const tag = raw.trim();
  if (!tag) return "Enter a tag.";
  if (tag.length > MAX_TAG) return `Use at most ${MAX_TAG} characters.`;
  if (/[\u0000-\u001f\u007f]/.test(tag)) return "Use a tag without control characters.";
  return null;
}

const WHY: Record<string, string> = {
  forbidden: "you don't have permission",
  "not found": "it no longer exists",
  unreachable: "the console couldn't be reached",
};

const CLIENT_WHY: Record<ClientKeptReason, string> = {
  forbidden: "you don't have permission to delete it",
  validator: "it's the organization's validator",
  error: "the server returned an error",
};

/** Nodes that are gone, which a search can go on finding for a while. */
export function deletedNames(op: BulkOperation, results: BulkResult[]): Set<string> {
  return new Set(
    op.kind === "delete"
      ? results.filter((r) => "done" in r || "clientKept" in r).map((r) => r.name)
      : [],
  );
}

export type BulkProblem = { text: string; names: string[] };

export type BulkOutcome = {
  title: string;
  problems: BulkProblem[];
  /** Worth another try, in full. */
  failed: string[];
};

const NOT_DONE = {
  delete: "deleted",
  "add-tag": "tagged",
  "remove-tag": "changed",
  move: "moved",
} as const;

/** What happened, in words: one line in total, then one per kind of problem. */
export function describeOutcome(op: BulkOperation, results: BulkResult[]): BulkOutcome {
  const not = NOT_DONE[op.kind];
  // A node whose client stayed is still deleted.
  const done = results.filter((r) => "done" in r || "clientKept" in r).length;
  const unchanged = results.filter((r) => "unchanged" in r).map((r) => r.name);
  const skipped = results.filter((r) => "skipped" in r).map((r) => r.name);
  const groups = new Map<string, string[]>();
  const add = (why: string, name: string) => groups.set(why, [...(groups.get(why) ?? []), name]);
  const clients = new Map<ClientKeptReason, string[]>();
  for (const r of results) {
    if ("error" in r) add(r.error, r.name);
    if ("clientKept" in r) clients.set(r.clientKept, [...(clients.get(r.clientKept) ?? []), r.name]);
  }
  const who = (names: string[]) => (names.length > 3 ? count(names.length, "node") : list(names));
  const were = (names: string[]) => (names.length === 1 ? "wasn't" : "weren't");
  const problems: BulkProblem[] = [
    ...[...groups].map(([error, names]) => ({
      names,
      text: `${who(names)} ${were(names)} ${not}: ${WHY[error] ?? error}.`,
    })),
    ...[...clients].map(([reason, names]) => ({
      names,
      text: `${
        names.length > 3 ? `The clients of ${count(names.length, "node")}` : `The client${names.length === 1 ? "" : "s"} of ${list(names)}`
      } ${were(names)} deleted: ${CLIENT_WHY[reason]}. ${names.length === 1 ? "Its key keeps" : "Their keys keep"} working.`,
    })),
    ...(skipped.length
      ? [
          {
            names: skipped,
            text: `${who(skipped)} ${skipped.length === 1 ? "was" : "were"} skipped: ${skipped.length === 1 ? "it uses" : "they use"} a policy, so an environment has no effect.`,
          },
        ]
      : []),
  ];
  const total = results.length - unchanged.length;
  const changed = done === total ? count(done, "node") : `${done} of ${count(total, "node")}`;
  const title = {
    delete: `Deleted ${changed}`,
    "add-tag": `Tagged ${changed} with ${"tag" in op && op.tag}`,
    "remove-tag": `Removed ${"tag" in op && op.tag} from ${changed}`,
    move: `Moved ${changed} to ${"environment" in op && op.environment}`,
  }[op.kind];
  const already = {
    delete: "",
    "add-tag": "already had it",
    "remove-tag": "didn't have it",
    move: unchanged.length === 1 ? "was already there" : "were already there",
  }[op.kind];
  return {
    title: `${total === 0 ? "Nothing to change" : title}${
      unchanged.length ? `; ${unchanged.length} ${already}` : ""
    }`,
    problems,
    failed: results
      .filter((r) => "error" in r || ("clientKept" in r && r.clientKept !== "validator"))
      .map((r) => r.name),
  };
}
