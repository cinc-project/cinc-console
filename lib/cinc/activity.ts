// Pure logic for telling a node that fails its runs from one that is silent,
// from two facts: its last check-in, and the last request its client signed.

import { MISSING_AFTER_MS } from "./thresholds";

/** What the server saw one client sign. Times are unix ms. */
export type SigningEntry = {
  /** Signing protocol of the last request, e.g. "1.3"; null if none was seen. */
  version: string | null;
  lastSigned: number | null;
};

/** Every client's entry, since the server started recording. */
export type SigningActivity = { since: number; clients: Map<string, SigningEntry> };

/**
 * ok:      checked in lately, nothing suspicious
 * failing: its client reaches the server but runs don't finish
 * offline: no check-in and no contact
 * missing: no check-in, and we can't tell which of the two it is
 */
export type NodeActivity = "ok" | "failing" | "offline" | "missing";

/**
 * A run signs requests from start to finish and saves `ohai_time` (taken at its
 * start) only when it succeeds. Contact this long after the last check-in
 * therefore means a later run started and didn't finish. Long enough that one
 * slow run doesn't count.
 */
export const FAILING_AFTER_MS = 2 * 60 * 60 * 1000;

/** The node's client, matched by name; undefined when none of that name is known. */
export function contactOf(
  signing: SigningActivity | null,
  node: string,
): SigningEntry | undefined {
  return signing?.clients.get(node);
}

export function nodeActivity(
  node: { name: string; ohaiTime: number | null },
  signing: SigningActivity | null,
  nowMs: number,
): NodeActivity {
  const checkIn = node.ohaiTime === null ? null : node.ohaiTime * 1000;
  const missing = checkIn === null || nowMs - checkIn > MISSING_AFTER_MS;
  const contact = contactOf(signing, node.name);
  const last = contact?.lastSigned ?? null;
  if (
    last !== null &&
    nowMs - last <= MISSING_AFTER_MS &&
    (checkIn === null || last - checkIn >= FAILING_AFTER_MS)
  ) {
    return "failing";
  }
  if (!missing) return "ok";
  // Silence only means something once the server has listened long enough, and
  // only for a client we know by this name.
  if (signing && contact && nowMs - signing.since > MISSING_AFTER_MS) return "offline";
  return "missing";
}
