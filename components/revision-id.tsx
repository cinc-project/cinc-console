/** Chars of a revision id shown before it's elided; enough to tell revisions apart. */
const SHORT = 10;

/** A revision id, elided the way RevisionId shows it, for plain-text places. */
export function shortRevision(revision: string): string {
  return revision.length <= SHORT + 2 ? revision : `${revision.slice(0, SHORT)}…`;
}

export function policyHref(org: string, policy: string): string {
  return `/orgs/${encodeURIComponent(org)}/policies/${encodeURIComponent(policy)}`;
}

/** The page of one revision of a policy. */
export function revisionHref(org: string, policy: string, revision: string): string {
  return `${policyHref(org, policy)}/revisions/${encodeURIComponent(revision)}`;
}

export function groupHref(org: string, group: string): string {
  return `/orgs/${encodeURIComponent(org)}/policy_groups/${encodeURIComponent(group)}`;
}

/** One side of a comparison: whatever a group pins, or a revision by id. */
export type CompareSide = { group: string } | { revision: string };

export function sideParam(side: CompareSide): string {
  return "group" in side ? `group:${side.group}` : `revision:${side.revision}`;
}

/** A missing side is left for the compare page to choose. */
export function compareHref(
  org: string,
  policy: string,
  sides: { from?: CompareSide; to?: CompareSide } = {},
): string {
  const q = new URLSearchParams();
  if (sides.from) q.set("from", sideParam(sides.from));
  if (sides.to) q.set("to", sideParam(sides.to));
  const query = q.toString();
  return `${policyHref(org, policy)}/compare${query ? `?${query}` : ""}`;
}

/**
 * A policy revision id. Policyfile revisions are 64-char SHA-256 hashes, so the
 * visible text is the first few characters; the full id is on hover (`title`)
 * and is what a screen reader reads, so the accessible name never truncates.
 */
export function RevisionId({ revision }: { revision: string }) {
  if (revision.length <= SHORT + 2) {
    return <span className="font-mono">{revision}</span>;
  }
  return (
    <span className="font-mono" title={revision}>
      <span aria-hidden="true">{shortRevision(revision)}</span>
      <span className="sr-only">{revision}</span>
    </span>
  );
}
