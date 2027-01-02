"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/lib/nav";
import { shortRevision } from "@/components/revision-id";

type Crumb = { label: string; href: string; link: boolean };

// Node detail tabs are child routes (/nodes/<name>/hardware); show their tab
// label rather than the raw slug.
const NODE_TAB_LABELS: Record<string, string> = {
  "run-list": "Run list & tags",
  hardware: "Hardware",
  attributes: "Attributes",
  json: "Raw JSON",
};

const PERMISSION_KINDS: Record<string, string> = {
  organization: "Organization",
  containers: "Object types",
  data: "Data Bags",
  groups: "Groups",
  users: "Users",
};

/**
 * The label of a path word that is part of the route, or undefined for an
 * object's name. It goes by position: every org has a group called "users".
 */
function routeWord(rest: string[], i: number): string | undefined {
  const [section, seg] = [rest[0], rest[i]];
  if (section === "data_bags" && i === 2 && seg === "new") return "New item";
  if (i !== 1) return undefined;
  if (section === "members") return { groups: "Groups", users: "Users", "new-user": "New user" }[seg];
  if (section === "permissions") return PERMISSION_KINDS[seg] ?? NAV.find((n) => n.slug === seg)?.label;
  if (seg === "new") return "New";
  return section === "nodes" && seg === "bootstrap" ? "Bootstrap" : undefined;
}

/**
 * Path-derived breadcrumb for org pages, e.g. `acme > Data Bags > secrets >
 * api_key`. The org and section/object segments link to their pages; segments
 * with no page of their own ("groups" and "users" under members, the kind
 * under permissions) are shown as plain text. The last crumb is the current page. The org
 * home is "Dashboard". Nothing renders outside /orgs/ORG.
 */
export function Breadcrumbs() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "orgs" || parts.length < 2) return null;

  const org = parts[1];
  const rest = parts.slice(2);

  const crumbs: Crumb[] = [
    { label: decodeURIComponent(org), href: `/orgs/${org}`, link: rest.length > 0 },
  ];
  if (rest.length === 0) crumbs.push({ label: "Dashboard", href: "#dashboard", link: false });
  let acc = `/orgs/${org}`;
  rest.forEach((seg, i) => {
    acc += `/${seg}`;
    // /policies/NAME/revisions/REV: "revisions" has no page and says nothing.
    if (rest[0] === "policies" && i === 2 && seg === "revisions") return;
    const isSection = i === 0;
    const nodeTab = rest[0] === "nodes" && i === 2 ? NODE_TAB_LABELS[seg] : undefined;
    const label = isSection
      ? (NAV.find((n) => n.slug === seg)?.label ?? decodeURIComponent(seg))
      : (rest[0] === "policies" && i === 2 && seg === "compare") ||
          ((rest[0] === "environments" || rest[0] === "nodes") && i === 1 && seg === "compare")
        ? "Compare"
        : rest[0] === "policies" && i === 3
          ? shortRevision(decodeURIComponent(seg))
          : (nodeTab ?? routeWord(rest, i) ?? decodeURIComponent(seg));
    // Path segments with no page of their own: "groups" and "users" under
    // /members, and the object kind under /permissions (…/permissions/nodes/web01).
    const structural =
      (i === 1 && rest[0] === "members" && (seg === "groups" || seg === "users")) ||
      (i === 1 && rest[0] === "permissions" && seg !== "organization" && rest.length > 2);
    crumbs.push({ label, href: acc, link: !structural });
  });

  return (
    <nav aria-label="Breadcrumb" className="mb-3">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={c.href} className="flex items-center gap-1">
              {i > 0 && (
                <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 text-muted" />
              )}
              {last ? (
                <span aria-current="page" className="text-text">
                  {c.label}
                </span>
              ) : c.link ? (
                <Link href={c.href} className="hover:text-link">
                  {c.label}
                </Link>
              ) : (
                <span>{c.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
