"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button, buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

/** Title and actions of the nodes page. */
export function NodesHeader({
  createHref,
  bootstrapHref,
  exportHref,
}: {
  createHref: string;
  /** The default way to add a node: bootstrap an existing machine. */
  bootstrapHref: string;
  /** null while the query is invalid: there's nothing to share or export. */
  exportHref: string | null;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: the address bar still has the link.
    }
  }

  return (
    <PageHeader
      title="Nodes"
      actions={
        <span className="flex flex-wrap items-center gap-2">
          {exportHref && (
            <>
              <Button variant="secondary" onClick={copyLink}>
                <span role="status">{copied ? "Link copied" : "Copy link"}</span>
              </Button>
              {/* A download from a route handler, which Link would try to render. */}
              <a href={exportHref} download className={buttonClass("secondary")}>
                Export CSV
              </a>
            </>
          )}
          <Link href={bootstrapHref} className={buttonClass("primary")}>
            Bootstrap a node
          </Link>
          <ActionMenu
            label="More ways to add a node"
            variant="secondary"
            items={[
              {
                label: "Create node only",
                hint: "Just the node object, no client or key. For your own automation.",
                onSelect: () => router.push(createHref), // nosemgrep: js-express-xss
              },
            ]}
          />
        </span>
      }
    />
  );
}
