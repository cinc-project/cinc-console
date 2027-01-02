import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import { SiteFooter } from "@/components/site-footer";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <main className="flex flex-1 items-center justify-center bg-[radial-gradient(40rem_24rem_at_50%_22%,rgb(124_39_255/0.16),transparent)] p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex flex-col items-center text-center">
            <Image src="/cinc/logo-icon.png" alt="" width={56} height={56} priority unoptimized className="mb-5" />
            <h1 className="text-2xl font-semibold tracking-tight text-text">Sign in to Cinc Console</h1>
            <p className="mt-1.5 text-sm text-muted">Use your Cinc Server username and password.</p>
          </div>
          <Suspense fallback={null}>
            <LoginForm />
          </Suspense>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
