"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { Avatar, initials } from "@/components/ui/avatar";

const ITEM =
  "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-text hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link";

/** Who is signed in, with their profile and sign-out. `inline` lists it open, for the drawer. */
export function UserMenu({ name, inline = false }: { name: string; inline?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
    };
    const down = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", down);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", down);
    };
  }, [open]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }
  const items = (
    <>
      <Link href="/profile" className={ITEM} onClick={() => setOpen(false)}>
        <UserRound aria-hidden="true" className="h-4 w-4 text-muted" /> Your profile
      </Link>
      <button type="button" className={ITEM} onClick={logout}>
        <LogOut aria-hidden="true" className="h-4 w-4 text-muted" /> Sign out
      </button>
    </>
  );
  if (inline)
    return (
      <div>
        <p className="mb-1 flex items-center gap-2.5 px-3 py-1.5 text-sm font-medium text-text">
          <Avatar name={name} />
          <span className="truncate">{name}</span>
        </p>
        {items}
      </div>
    );
  return (
    <div
      ref={root}
      className="relative"
      onBlur={(e) => {
        if (open && !root.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        // Starts with what it shows, so voice control users can say it (WCAG 2.5.3).
        aria-label={`${initials(name)}, account menu for ${name}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full p-0.5 pr-2 text-sm text-text hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
      >
        <Avatar name={name} />
        <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 text-muted" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-1.5 w-56 rounded-lg border border-border bg-surface p-1 shadow-[var(--shadow-md)]">
          <p className="mb-1 truncate border-b border-border px-3 pb-2 pt-1.5 text-sm font-medium">{name}</p>
          {items}
        </div>
      )}
    </div>
  );
}
