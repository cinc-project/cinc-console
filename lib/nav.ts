type NavItem = { label: string; slug: string };

/** The org-scoped object sections, grouped for the sidebar. */
export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Fleet",
    items: [
      { label: "Nodes", slug: "nodes" },
      { label: "Environments", slug: "environments" },
      { label: "Policy Groups", slug: "policy_groups" },
    ],
  },
  {
    label: "Configuration",
    items: [
      { label: "Policies", slug: "policies" },
      { label: "Roles", slug: "roles" },
      { label: "Cookbooks", slug: "cookbooks" },
      { label: "Data Bags", slug: "data_bags" },
    ],
  },
  {
    label: "Access",
    items: [
      { label: "Members", slug: "members" },
      { label: "Clients", slug: "clients" },
      { label: "Permissions", slug: "permissions" },
    ],
  },
];

/** The same sections in one list, for the ⌘K palette and breadcrumbs. */
export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
