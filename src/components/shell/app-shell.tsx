import type * as React from "react";

import { AccountProvider, type ShellAccount } from "@/components/shell/account";
import { CommandMenu } from "@/components/shell/command-menu";
import { CommandMenuProvider } from "@/components/shell/command-menu-context";
import { MobileHeader, MobileTabBar } from "@/components/shell/mobile-nav";
import { Sidebar } from "@/components/shell/sidebar";

/** Persistent chrome for every signed-in page: sidebar, mobile nav, jump-to menu. */
export function AppShell({
  account = null,
  children,
}: {
  account?: ShellAccount | null;
  children: React.ReactNode;
}) {
  return (
    <AccountProvider account={account}>
      <CommandMenuProvider>
        <a
          href="#main"
          className="fixed top-2 left-2 z-50 -translate-y-16 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-transform focus-visible:translate-y-0"
        >
          Skip to content
        </a>
        <div className="flex min-h-dvh">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <MobileHeader />
            <main
              id="main"
              tabIndex={-1}
              className="flex-1 px-4 pt-6 pb-28 outline-none md:px-8 md:pt-10 md:pb-16"
            >
              <div className="mx-auto w-full max-w-[1080px]">{children}</div>
            </main>
          </div>
        </div>
        <MobileTabBar />
        <CommandMenu />
      </CommandMenuProvider>
    </AccountProvider>
  );
}
