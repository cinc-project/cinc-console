"use client";

import { useId } from "react";
import { useRouter } from "next/navigation";

/** Switches the page to another version, in place. */
export function VersionSelect({
  path,
  versions,
  current,
}: {
  path: string;
  /** Newest first. */
  versions: string[];
  current: string;
}) {
  const id = useId();
  const router = useRouter();
  return (
    <div className="w-full space-y-1.5 sm:w-56">
      <label htmlFor={id} className="block text-sm text-muted">
        Version
      </label>
      <select
        id={id}
        value={current}
        onChange={(e) =>
          router.push(`${path}?${new URLSearchParams({ version: e.target.value })}`, { scroll: false }) // nosemgrep: js-express-xss
        }
        className="w-full rounded-md border border-control bg-bg px-3 py-2.5 font-mono text-sm text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
      >
        {versions.map((v, i) => (
          <option key={v} value={v}>
            {v}
            {i === 0 && " (latest)"}
          </option>
        ))}
      </select>
    </div>
  );
}
