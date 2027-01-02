"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FormDialog } from "@/components/ui/form-dialog";
import { Button } from "@/components/ui/button";
import { IconWarning } from "@/components/ui/icons";
import { RevisionId, compareHref, shortRevision } from "@/components/revision-id";
import { cn } from "@/lib/utils";
import type { PromoteResult } from "@/app/orgs/[org]/policies/actions";
import type { PromotionPreview } from "@/lib/cinc/promote";
import type { Fetched } from "@/lib/cinc/safe-get";

export type GroupPin = { name: string; revision: string | null };

export type PromoteActions = {
  onPreview: (group: string, revision: string) => Promise<Fetched<PromotionPreview>>;
  onPromote: (group: string, revision: string, expected: string | null) => Promise<PromoteResult>;
};

const selectClass =
  "w-full rounded-md border border-control bg-bg px-3 py-2.5 font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link";

const textLink = "text-link underline hover:no-underline";

function explain(error: string, group: string): string {
  if (error === "forbidden")
    return `You need update permission on both this policy and the ${group} group to do this.`;
  if (error === "not found")
    return "The policy group or this revision no longer exists. Reload the page.";
  return `Couldn't do this: ${error}.`;
}

type Loaded = { key: string; result: Fetched<PromotionPreview> };
type Conflict = { was: string | null; pin: string | null };

/**
 * Pin a revision of a policy in a group. One of the two is given by where the
 * dialog was opened and the other is chosen here. It shows what would change
 * first, and hands the pin it compared against to the action, which refuses if
 * the group has moved since.
 */
export function PromoteDialog({
  org,
  policy,
  groups,
  revisions = [],
  revision: fixedRevision,
  group: fixedGroup,
  onPreview,
  onPromote,
  onClose,
}: PromoteActions & {
  org: string;
  policy: string;
  groups: GroupPin[];
  /** Choices when the group is given. */
  revisions?: string[];
  revision?: string;
  group?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const id = useId();
  // Groups that don't have the revision yet are the ones worth offering first.
  const groupChoices = [...groups].sort(
    (a, b) => Number(a.revision === fixedRevision) - Number(b.revision === fixedRevision),
  );
  const pinOf = (name: string | undefined) => groups.find((g) => g.name === name)?.revision ?? null;
  const revisionChoices = revisions.filter((r) => r !== pinOf(fixedGroup));

  const [group, setGroup] = useState(fixedGroup ?? groupChoices[0]?.name ?? "");
  const [revision, setRevision] = useState(fixedRevision ?? revisionChoices[0] ?? "");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const key = `${group}\n${revision}`;
  // An answer for an earlier choice is not an answer for this one.
  const result = loaded?.key === key ? loaded.result : null;
  const preview = result && "data" in result ? result.data : null;
  const pin = conflict ? conflict.pin : preview ? preview.pin : pinOf(group);
  const same = pin === revision;

  useEffect(() => {
    if (!group || !revision) return;
    let active = true;
    void onPreview(group, revision)
      .catch(() => ({ error: "the server didn't answer" }))
      .then((r) => {
        if (active) setLoaded({ key: `${group}\n${revision}`, result: r });
      });
    return () => {
      active = false;
    };
  }, [group, revision, onPreview]);

  function choose(set: (value: string) => void, value: string) {
    set(value);
    setConflict(null);
    setError(null);
  }

  function promote() {
    setError(null);
    startTransition(async () => {
      const res = await onPromote(group, revision, pin).catch(() => ({
        error: "the server didn't answer",
      }));
      if ("conflict" in res) {
        setConflict({ was: pin, pin: res.conflict.pin });
      } else if ("error" in res) {
        setError(explain(res.error, group));
      } else {
        onClose();
        router.refresh();
      }
    });
  }

  const short = shortRevision(revision);
  return (
    <FormDialog
      wide
      title={fixedGroup ? `Change ${policy} in ${fixedGroup}` : `Promote ${policy}`}
      submitLabel={`Promote to ${group}`}
      canSubmit={Boolean(group && revision) && !same && (preview !== null || conflict !== null)}
      pending={pending}
      error={error ?? (result && "error" in result ? explain(result.error, group) : null)}
      onSubmit={promote}
      onCancel={onClose}
    >
      {conflict && (
        <div
          role="alert"
          className="flex gap-3 rounded-md border border-warn/60 bg-warn/10 px-4 py-3 text-sm text-text"
        >
          <span aria-hidden="true" className="mt-0.5 text-warn">
            <IconWarning />
          </span>
          <p>
            Someone changed {group} while this was open. Nothing was promoted. Check the new
            comparison before you continue.
          </p>
        </div>
      )}

      {/* After a conflict the choice is made; only the pin is new. */}
      {!conflict && (
        <div className="space-y-1.5">
          <label htmlFor={`${id}-choice`} className="block text-sm text-muted">
            {fixedGroup ? "Revision" : "Policy group"}
          </label>
          {fixedGroup ? (
            <select
              id={`${id}-choice`}
              className={selectClass}
              value={revision}
              disabled={pending}
              onChange={(e) => choose(setRevision, e.target.value)}
            >
              {revisionChoices.map((r) => {
                const pinned = groups.filter((g) => g.revision === r).map((g) => g.name);
                return (
                  <option key={r} value={r}>
                    {shortRevision(r)}
                    {pinned.length > 0 && ` · pinned in ${pinned.join(", ")}`}
                  </option>
                );
              })}
            </select>
          ) : (
            <select
              id={`${id}-choice`}
              className={selectClass}
              value={group}
              disabled={pending}
              onChange={(e) => choose(setGroup, e.target.value)}
            >
              {groupChoices.map((g) => (
                <option key={g.name} value={g.name}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      <dl className="grid grid-cols-2 items-center gap-3 rounded-md border border-border bg-bg px-3.5 py-3 text-sm">
        <div>
          <dt className="text-xs text-muted">
            Pinned now
            {conflict?.was && (
              <>
                {" "}
                (was <RevisionId revision={conflict.was} />)
              </>
            )}
          </dt>
          <dd className="break-all">{pin ? <RevisionId revision={pin} /> : "Nothing"}</dd>
        </div>
        <div className="relative pl-7 before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:text-muted before:content-['→']">
          <dt className="text-xs text-muted">After promotion</dt>
          <dd className="break-all">
            <RevisionId revision={revision} />
          </dd>
        </div>
      </dl>

      {conflict ? (
        <p className="text-sm">
          <a
            className={textLink}
            href={compareHref(org, policy, { from: { group }, to: { revision } })}
            target="_blank"
            rel="noreferrer"
          >
            Compare the new pin with {short}{" "}
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </p>
      ) : (
        <div aria-live="polite" className="space-y-4 text-sm">
          {same ? (
            <p>
              <span className="font-mono">{group}</span> already pins this revision.
            </p>
          ) : !result ? (
            <p className="text-muted">Comparing the two revisions…</p>
          ) : (
            preview && (
              <>
                <p>
                  {preview.summary ??
                    (pin
                      ? "The two revisions couldn't be compared."
                      : "The group doesn't pin this policy yet.")}{" "}
                  {pin && (
                    <a
                      className={cn(textLink, "whitespace-nowrap")}
                      href={compareHref(org, policy, { from: { group }, to: { revision } })}
                      target="_blank"
                      rel="noreferrer"
                    >
                      See every change{" "}
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  )}
                </p>
                {preview.nodes && (
                  <p>
                    <strong className="font-semibold">
                      {preview.nodes.total} node{preview.nodes.total === 1 ? "" : "s"}
                    </strong>{" "}
                    in {group} pick{preview.nodes.total === 1 ? "s" : ""} this up on{" "}
                    {preview.nodes.total === 1 ? "its" : "their"} next run.
                    {preview.nodes.behind > 0 &&
                      ` ${preview.nodes.behind} of them ${
                        preview.nodes.behind === 1 ? "hasn't" : "haven't"
                      } finished the current revision yet.`}
                  </p>
                )}
                {pin && (
                  <p className="text-muted">
                    To go back, promote{" "}
                    <span className="text-text">
                      <RevisionId revision={pin} />
                    </span>{" "}
                    again.
                  </p>
                )}
              </>
            )
          )}
        </div>
      )}
    </FormDialog>
  );
}

/** A button that opens the dialog; mounted fresh each time it opens. */
export function PromoteButton({
  label,
  ariaLabel,
  variant = "secondary",
  className,
  ...dialog
}: Omit<Parameters<typeof PromoteDialog>[0], "onClose"> & {
  label: string;
  ariaLabel?: string;
  variant?: "primary" | "secondary" | "link";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant={variant}
        className={className}
        aria-label={ariaLabel}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      {open && <PromoteDialog {...dialog} onClose={() => setOpen(false)} />}
    </>
  );
}
