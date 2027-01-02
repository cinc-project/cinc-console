// Pure: turn the compare page's `from` and `to` into two revisions.

import { sideParam, type CompareSide } from "@/components/revision-id";
import type { GroupPin } from "@/components/rollout/promote-dialog";

export type ResolvedSide = {
  /** The select's value. */
  value: string;
  /** Column heading: the group's name, or the revision itself. */
  group: string | null;
  revision: string;
};

/** A `group:NAME` or `revision:ID` parameter that exists, or null. */
function resolve(
  param: string | undefined,
  pins: GroupPin[],
  revisions: string[],
): ResolvedSide | null {
  if (param?.startsWith("group:")) {
    const pin = pins.find((g) => g.name === param.slice("group:".length));
    return pin?.revision ? { value: param, group: pin.name, revision: pin.revision } : null;
  }
  if (param?.startsWith("revision:")) {
    const revision = param.slice("revision:".length);
    return revisions.includes(revision) ? { value: param, group: null, revision } : null;
  }
  return null;
}

/** Everything that can be compared: each group's pin, then each revision. */
function sides(pins: GroupPin[], revisions: string[]): CompareSide[] {
  return [
    ...pins.filter((g) => g.revision !== null).map((g) => ({ group: g.name })),
    ...revisions.map((revision) => ({ revision })),
  ];
}

/**
 * The two sides to show. A side that's missing, or names something that's gone,
 * becomes the first choice that differs from the other, so a link may give
 * just the side it cares about.
 */
export function resolveSides(
  params: { from?: string; to?: string },
  pins: GroupPin[],
  revisions: string[],
): { from: ResolvedSide; to: ResolvedSide } | null {
  const choices = sides(pins, revisions).map(
    (s) => resolve(sideParam(s), pins, revisions) as ResolvedSide,
  );
  if (choices.length === 0) return null;
  const other = (than: ResolvedSide | null) =>
    choices.find((c) => than !== null && c.revision !== than.revision) ?? choices[0];
  let from = resolve(params.from, pins, revisions);
  let to = resolve(params.to, pins, revisions);
  from ??= to ? other(to) : choices[0];
  to ??= other(from);
  return { from, to };
}
