import "server-only";
import { cincRequest } from "./client";
import { isCincError } from "./errors";
import { cincPath } from "./path";
import type { SigningActivity, SigningEntry } from "./activity";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function time(v: unknown): number | null {
  const ms = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isNaN(ms) ? null : ms;
}

/** Parse a `/_cinc/signing` body, or null if it isn't one. */
export function parseSigning(data: unknown): SigningActivity | null {
  if (!isRecord(data) || !Array.isArray(data.clients)) return null;
  const since = time(data.since);
  if (since === null) return null;
  const clients = new Map<string, SigningEntry>();
  for (const c of data.clients) {
    if (!isRecord(c) || typeof c.name !== "string") continue;
    clients.set(c.name, {
      version: typeof c.version === "string" ? c.version : null,
      lastSigned: time(c.last_signed),
    });
  }
  return { since, clients };
}

/** How long to remember that a server has no such route, or refused it. */
const REFUSED_MS = 10 * 60 * 1000;
const MAX_REFUSALS = 1000;
const refusedUntil = new Map<string, number>();

/** For tests. */
export function forgetRefusals(): void {
  refusedUntil.clear();
}

/**
 * How each client last signed a request (`GET /_cinc/signing`), or null when
 * that isn't available. Only cinc-server-ng has the route, and it needs read on
 * the org and its clients, so this never fails a page: callers show what they
 * would without it. A 403 or 404 is remembered for a while, or the dashboard's
 * poll would repeat it, and log it, every few seconds.
 */
export async function fetchSigning(
  user: string,
  org: string,
  nowMs: number,
): Promise<SigningActivity | null> {
  const key = JSON.stringify([user, org]);
  if ((refusedUntil.get(key) ?? 0) > nowMs) return null;
  try {
    return parseSigning(
      await cincRequest<unknown>({
        user,
        org,
        method: "GET",
        path: cincPath`/_cinc/signing`,
      }),
    );
  } catch (e) {
    if (isCincError(e) && (e.forbidden || e.notFound)) {
      if (refusedUntil.size >= MAX_REFUSALS) refusedUntil.clear();
      refusedUntil.set(key, nowMs + REFUSED_MS);
    }
    return null;
  }
}
