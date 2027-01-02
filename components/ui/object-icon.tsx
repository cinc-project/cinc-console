import {
  Boxes, BookOpen, Building2, Database, KeyRound, Layers, LayoutDashboard, type LucideIcon,
  Server, ShieldCheck, FileLock2, User, Users, Tags, Container, UploadCloud, Archive,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** One icon per kind of object, used wherever that kind appears. */
const ICONS = {
  dashboard: LayoutDashboard,
  organization: Building2,
  nodes: Server,
  roles: Tags,
  environments: Layers,
  data_bags: Database,
  data: Database,
  cookbooks: BookOpen,
  cookbook_artifacts: Archive,
  policies: FileLock2,
  policy_groups: Boxes,
  members: Users,
  groups: Users,
  users: User,
  clients: KeyRound,
  permissions: ShieldCheck,
  containers: Container,
  sandboxes: UploadCloud,
} satisfies Record<string, LucideIcon>;

export type ObjectKind = keyof typeof ICONS;

/** Decorative: the kind is always in the text beside it. */
export function ObjectIcon({ kind, className }: { kind: string; className?: string }) {
  const Icon = ICONS[kind as ObjectKind] ?? Container;
  return <Icon aria-hidden="true" strokeWidth={1.75} className={cn("shrink-0", className ?? "h-4 w-4")} />;
}

/** The icon in a tile, for page titles and cards. */
export function ObjectTile({ kind, small = false }: { kind: string; small?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center border border-primary/30 bg-primary/15 text-link",
        small ? "h-8 w-8 rounded-md" : "h-11 w-11 rounded-lg",
      )}
    >
      <ObjectIcon kind={kind} className={small ? "h-4 w-4" : "h-[22px] w-[22px]"} />
    </span>
  );
}
