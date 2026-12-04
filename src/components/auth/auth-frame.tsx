import Link from "next/link";
import type * as React from "react";

import { Eyebrow } from "@/components/auth/auth-parts";
import { AuthShowcase } from "@/components/auth/auth-showcase";
import { LogoMark, Wordmark } from "@/components/shell/logo";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Alert } from "@/components/ui/alert";
import { LOGIN_PATH } from "@/lib/auth/routes";
import { getSupabaseEnv } from "@/lib/env/public";

/**
 * Chrome for screens outside the app shell (sign-in, onboarding): logo,
 * theme toggle, a centred form column and a privacy note. `showcase` adds a
 * product preview beside the form on wide screens.
 */
export function AuthFrame({
  children,
  showcase = false,
  homeHref = LOGIN_PATH,
}: {
  children: React.ReactNode;
  showcase?: boolean;
  homeHref?: string;
}) {
  const configured = getSupabaseEnv() !== null;
  return (
    <div className="flex min-h-dvh">
      <div className="flex min-w-0 flex-1 flex-col px-5 sm:px-8">
        <header className="flex h-16 shrink-0 items-center justify-between">
          <Link
            href={homeHref}
            aria-label="Stash home"
            className="-ml-1 flex h-10 items-center gap-2.5 rounded-md px-1"
          >
            <LogoMark />
            <Wordmark />
          </Link>
          <ThemeToggle />
        </header>

        <main id="main" className="flex flex-1 items-center justify-center py-10 sm:py-16">
          <div className="w-full max-w-[380px]">
            {configured ? null : (
              <Alert tone="info" className="mb-8">
                Sign-in isn&apos;t connected yet. Add{" "}
                <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{" "}
                <code className="font-mono text-xs">.env.local</code>, then restart.
              </Alert>
            )}
            {children}
          </div>
        </main>

        <footer className="flex h-16 shrink-0 items-center">
          <Eyebrow>
            Private by default
            <span className="hidden sm:inline"> · you choose what to share</span>
          </Eyebrow>
        </footer>
      </div>

      {showcase ? (
        <aside className="hidden w-[min(46vw,680px)] shrink-0 p-3 lg:block">
          <div className="sticky top-3 h-[calc(100dvh-1.5rem)]">
            <AuthShowcase />
          </div>
        </aside>
      ) : null}
    </div>
  );
}
