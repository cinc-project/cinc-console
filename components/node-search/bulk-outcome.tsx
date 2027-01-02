"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { WarningBox } from "@/components/ui/warning-box";
import { describeOutcome } from "@/lib/bulk-nodes";
import type { BulkRun } from "./use-bulk-run";

/** How a bulk action is going, then how it went. */
export function BulkOutcome({
  run,
  onRetry,
  onDismiss,
}: {
  run: BulkRun;
  onRetry: (names: string[]) => void;
  onDismiss: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The button that started this is gone with the selection, so focus comes here.
  useEffect(() => ref.current?.focus(), [run.running]);

  const { title, problems, failed } = describeOutcome(run.op, run.results);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="group"
      aria-label="Result of the last action"
      className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
    >
      {run.running ? (
        <p
          role="status"
          className="rounded-md border border-border bg-surface px-3.5 py-3 text-sm text-text"
        >
          Working… {run.results.length} of {run.total} nodes done. Keep this page open.
        </p>
      ) : problems.length === 0 ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-success/50 bg-success/10 px-3.5 py-3 text-sm text-text"
        >
          <p className="font-semibold">{title}</p>
          <Button variant="link" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
      ) : (
        <WarningBox
          role="alert"
          title={title}
          actions={
            <>
              {failed.length > 0 && (
                <Button variant="secondary" onClick={() => onRetry(failed)}>
                  Try {failed.length === 1 ? failed[0] : `${failed.length} nodes`} again
                </Button>
              )}
              <Button variant="link" onClick={onDismiss}>
                Dismiss
              </Button>
            </>
          }
        >
          {problems.map((p) => (
            <div key={p.text}>
              <p>{p.text}</p>
              {p.names.length > 3 && (
                <details className="mt-1">
                  <summary className="cursor-pointer text-link">Show which</summary>
                  <p className="max-h-40 overflow-y-auto break-words pt-1 font-mono text-xs">
                    {p.names.join(", ")}
                  </p>
                </details>
              )}
            </div>
          ))}
        </WarningBox>
      )}
    </div>
  );
}
