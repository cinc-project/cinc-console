import { Download, Plus } from "lucide-react";
import Link from "next/link";
import { ActionMenu } from "@/components/ui/action-menu";
import { buttonClass } from "@/components/ui/button";
import { CopyLinkButton } from "@/components/ui/copy-link-button";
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
  return (
    <PageHeader
      title="Nodes"
      kind="nodes"
      description="Every machine Cinc manages in this organization."
      actions={
        <span className="flex flex-wrap items-center gap-2">
          {exportHref && (
            <>
              <CopyLinkButton />
              {/* A download from a route handler, which Link would try to render. */}
              <a href={exportHref} download className={buttonClass("secondary")}>
                <Download aria-hidden="true" className="h-4 w-4" />
                Export CSV
              </a>
            </>
          )}
          <Link href={bootstrapHref} className={buttonClass("primary")}>
            <Plus aria-hidden="true" className="h-4 w-4" />
            Bootstrap a node
          </Link>
          <ActionMenu
            label="More ways to add a node"
            variant="secondary"
            items={[
              {
                label: "Create node only",
                hint: "Just the node object, no client or key. For your own automation.",
                href: createHref,
              },
            ]}
          />
        </span>
      }
    />
  );
}
