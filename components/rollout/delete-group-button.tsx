"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { ActionResult } from "@/lib/cinc/action";

/** Delete a whole policy group, from its page's header. */
export function DeleteGroupButton({
  org,
  group,
  pins,
  onDelete,
}: {
  org: string;
  group: string;
  /** How many policies it pins. */
  pins: number;
  onDelete: () => Promise<ActionResult>;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    setConfirm(false);
    setError(null);
    startTransition(async () => {
      const res = await onDelete();
      if ("ok" in res) {
        router.push(`/orgs/${encodeURIComponent(org)}/policy_groups`);
        router.refresh();
      } else {
        setError(
          res.error === "forbidden"
            ? "You don't have permission to delete this policy group."
            : res.error,
        );
      }
    });
  }

  return (
    <>
      <Button variant="danger" onClick={() => setConfirm(true)} disabled={pending}>
        Delete group
      </Button>
      {error && (
        <p role="alert" className="w-full text-sm text-danger">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={confirm}
        title={`Delete policy group ${group}?`}
        confirmLabel="Delete group"
        confirmVariant="danger"
        onConfirm={remove}
        onCancel={() => setConfirm(false)}
      >
        This deletes <span className="font-mono">{group}</span>
        {pins > 0 && ` and unpins ${pins === 1 ? "its policy" : `all ${pins} of its policies`}`}.
        Nodes in the group can&apos;t fetch a policy until one is promoted or pushed to it again.
        Policies and their revisions are kept.
      </ConfirmDialog>
    </>
  );
}
