import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { SiteFooter } from "@/components/site-footer";
import { UserMenu } from "@/components/user-menu";
import { APP_VERSION } from "@/lib/version";

/** The page frame for what isn't inside one organization. */
export function PlainShell({
  displayName,
  children,
}: {
  displayName: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b border-border bg-surface px-4 py-3">
        <Link
          href="/orgs"
          className="flex items-center gap-2 text-lg font-semibold tracking-tight"
        >
          <Image src="/cinc/logo-icon.png" alt="Cinc" width={22} height={22} priority unoptimized />
          <span className="text-text">console</span>
        </Link>
        <UserMenu name={displayName} />
      </header>
      <main className="flex-1">
        <div className="mx-auto max-w-3xl p-6">{children}</div>
      </main>
      <SiteFooter version={APP_VERSION} />
    </div>
  );
}
