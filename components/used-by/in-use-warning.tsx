import Link from "next/link";
import { WarningBox } from "@/components/ui/warning-box";
import type { InUse } from "./in-use";

/** The top of a delete dialog for something that's still used. */
export function InUseWarning({ inUse }: { inUse: InUse }) {
  return (
    <div className="mb-4 space-y-4">
      <WarningBox title={inUse.title}>
        <p>{inUse.detail}</p>
      </WarningBox>
      {inUse.links.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-text">
          {inUse.links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="text-link hover:underline">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
