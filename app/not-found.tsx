import { FileQuestion } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

/**
 * Themed 404 for unmatched routes and any `notFound()` call (e.g. a bogus org
 * slug). Without it the user drops to Next.js's bare default page.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md rounded-lg border border-border bg-surface p-8 text-center">
        <FileQuestion aria-hidden="true" strokeWidth={1.5} className="mx-auto mb-4 h-10 w-10 text-link" />
        <h1 className="mb-2 text-xl font-semibold">Page not found</h1>
        <p className="mb-6 text-sm text-muted">
          It may have been deleted or renamed, or the address may have a typo.
        </p>
        <Link href="/orgs" className={buttonClass()}>
          Go to your organizations
        </Link>
      </div>
    </main>
  );
}
