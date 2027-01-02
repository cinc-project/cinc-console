"use client";

import Link from "next/link";
import { useId } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { NAV_GROUPS } from "@/lib/nav";
import { ObjectIcon } from "@/components/ui/object-icon";

function NavLink({ href, label, icon, active }: { href: string; label: string; icon: string; active: boolean }) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors",
          active
            ? "bg-primary/15 font-medium text-link before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-link"
            : "text-muted-strong hover:bg-surface-2 hover:text-text",
        )}
      >
        <ObjectIcon kind={icon} />
        {label}
      </Link>
    </li>
  );
}

/** The org's sections, grouped by what they're for; shared by sidebar and drawer. */
export function PrimaryNavLinks({ org }: { org: string }) {
  const pathname = usePathname();
  const id = useId(); // the sidebar and the drawer can both be on the page
  const base = `/orgs/${encodeURIComponent(org)}`;
  return (
    <div className="space-y-5">
      <ul>
        <NavLink href={base} label="Dashboard" icon="dashboard" active={pathname === base} />
      </ul>
      {NAV_GROUPS.map((g) => (
        <div key={g.label}>
          <h2 id={`${id}-${g.label}`} className="mb-1 px-3 text-xs font-medium text-muted">{g.label}</h2>
          <ul aria-labelledby={`${id}-${g.label}`} className="space-y-0.5">
            {g.items.map((i) => {
              const href = `${base}/${i.slug}`;
              return (
                <NavLink key={i.slug} href={href} label={i.label} icon={i.slug}
                  active={pathname === href || pathname.startsWith(`${href}/`)} />
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
