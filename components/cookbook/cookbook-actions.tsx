"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ActionMenu } from "@/components/ui/action-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { InUseWarning } from "@/components/used-by/in-use-warning";
import type { InUse } from "@/components/used-by/in-use";
import type { ActionResult } from "@/lib/cinc/action";

/**
 * Delete the version on screen, or, from the menu, the whole cookbook. Both ask
 * first. Once nothing is left of the cookbook this returns to the list.
 */
export function CookbookActions({
  org,
  name,
  version,
  versions,
  versionInUse,
  cookbookInUse,
  onDeleteVersion,
  onDeleteCookbook,
}: {
  org: string;
  name: string;
  version: string;
  /** How many versions exist. */
  versions: number;
  /** What still uses this version, or the cookbook. */
  versionInUse?: InUse;
  cookbookInUse?: InUse;
  onDeleteVersion: (version: string) => Promise<ActionResult>;
  onDeleteCookbook: () => Promise<ActionResult>;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<"version" | "cookbook" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const list = `/orgs/${encodeURIComponent(org)}/cookbooks`;
  const all = `all ${versions} version${versions === 1 ? "" : "s"}`;

  function remove() {
    const what = confirm;
    setConfirm(null);
    setError(null);
    startTransition(async () => {
      const res = what === "version" ? await onDeleteVersion(version) : await onDeleteCookbook();
      if ("ok" in res) {
        // Without ?version=, the page shows the newest one left.
        const gone = what === "cookbook" || versions <= 1;
        router.push(gone ? list : `${list}/${encodeURIComponent(name)}`);
        router.refresh();
      } else {
        setError(
          res.error === "forbidden"
            ? "You don't have permission to delete cookbooks in this organization."
            : res.error,
        );
      }
    });
  }

  return (
    <>
      <ActionMenu
        label="More cookbook actions"
        variant="secondary"
        items={[
          { label: `Delete version ${version}`, icon: Trash2, danger: true, disabled: pending, onSelect: () => setConfirm("version") },
          {
            label: "Delete cookbook",
            icon: Trash2,
            hint: `Deletes ${all}.`,
            danger: true,
            disabled: pending,
            onSelect: () => setConfirm("cookbook"),
          },
        ]}
      />
      {error && (
        <p role="alert" className="w-full text-sm text-danger">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={confirm === "version"}
        title={`Delete version ${version}?`}
        confirmLabel={versionInUse ? "Delete anyway" : "Delete version"}
        confirmVariant="danger"
        onConfirm={remove}
        onCancel={() => setConfirm(null)}
      >
        {versionInUse && <InUseWarning inUse={versionInUse} />}
        This permanently removes version <span className="font-mono">{version}</span> of{" "}
        <span className="font-mono">{name}</span> from the server. This cannot be undone.
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === "cookbook"}
        title={`Delete cookbook ${name}?`}
        confirmLabel={cookbookInUse ? "Delete anyway" : `Delete ${all}`}
        confirmVariant="danger"
        onConfirm={remove}
        onCancel={() => setConfirm(null)}
      >
        {cookbookInUse && <InUseWarning inUse={cookbookInUse} />}
        This permanently deletes <strong>{all}</strong> of{" "}
        <span className="font-mono">{name}</span>. This cannot be undone.
      </ConfirmDialog>
    </>
  );
}
