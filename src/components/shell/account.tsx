"use client";

import Link from "next/link";
import { createContext, useContext } from "react";
import type * as React from "react";

import { cn } from "@/lib/utils";

/** The signed-in account, as much as the shell needs to show. */
export type ShellAccount = { username: string; email: string | null };

const AccountContext = createContext<ShellAccount | null>(null);

export function AccountProvider({
  account,
  children,
}: {
  account: ShellAccount | null;
  children: React.ReactNode;
}) {
  return <AccountContext value={account}>{children}</AccountContext>;
}

export function useAccount(): ShellAccount | null {
  return useContext(AccountContext);
}

export function Avatar({ username, className }: { username: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full bg-lilac font-display text-[11px] leading-none font-semibold text-lilac-ink uppercase dark:bg-lilac/20",
        className,
      )}
    >
      {username.slice(0, 1)}
    </span>
  );
}

/** Sidebar row linking to account settings. Collapses to the avatar in the rail. */
export function SidebarAccount() {
  const account = useAccount();
  if (!account) return null;
  return (
    <Link
      href="/settings#account"
      aria-label={`Account settings for @${account.username}`}
      title={`@${account.username}`}
      className={cn(
        "flex h-10 items-center gap-2.5 rounded-md px-2 transition-colors duration-150 hover:bg-foreground/[0.04]",
        "rail:mx-auto rail:size-9 rail:justify-center rail:px-0",
      )}
    >
      <Avatar username={account.username} />
      <span className="min-w-0 flex-1 rail:sr-only">
        <span className="block truncate text-sm leading-4 font-medium text-foreground">
          @{account.username}
        </span>
        {account.email ? (
          <span className="mt-0.5 block truncate text-xs leading-4 text-subtle-foreground">
            {account.email}
          </span>
        ) : null}
      </span>
    </Link>
  );
}

/** Compact avatar button for the mobile header. */
export function MobileAccount() {
  const account = useAccount();
  if (!account) return null;
  return (
    <Link
      href="/settings#account"
      aria-label={`Account settings for @${account.username}`}
      className="inline-flex size-9 items-center justify-center rounded-md transition-colors duration-150 hover:bg-foreground/[0.05]"
    >
      <Avatar username={account.username} />
    </Link>
  );
}
