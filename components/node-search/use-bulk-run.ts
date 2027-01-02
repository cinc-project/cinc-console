"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BULK_BATCH, type BulkOperation, type BulkResult } from "@/lib/bulk-nodes";

export type RunBatch = (
  names: string[],
  op: BulkOperation,
) => Promise<{ results: BulkResult[] } | { error: string }>;

export type BulkRun = {
  op: BulkOperation;
  results: BulkResult[];
  total: number;
  running: boolean;
};

/** Runs an operation batch by batch and keeps what happened to each node. */
export function useBulkRun(runBatch: RunBatch) {
  const router = useRouter();
  const [run, setRun] = useState<BulkRun | null>(null);

  async function start(names: string[], op: BulkOperation) {
    const results: BulkResult[] = [];
    setRun({ op, results: [], total: names.length, running: true });
    for (let at = 0; at < names.length; at += BULK_BATCH) {
      const batch = names.slice(at, at + BULK_BATCH);
      let failed: string | null = null;
      try {
        const res = await runBatch(batch, op);
        if ("results" in res) results.push(...res.results);
        else failed = res.error;
      } catch {
        // The request itself failed, so what this batch did isn't known.
        failed = "unreachable";
      }
      if (failed !== null) {
        const error = failed;
        // No use hammering on; the rest can be tried again from the result.
        results.push(...names.slice(at).map((name) => ({ name, error })));
        break;
      }
      setRun({ op, results: [...results], total: names.length, running: true });
    }
    setRun({ op, results, total: names.length, running: false });
    router.refresh();
  }

  return { run, start, dismiss: () => setRun(null) };
}
