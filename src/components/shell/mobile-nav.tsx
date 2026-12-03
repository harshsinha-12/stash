"use client";

import { Ellipsis, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";

import { MobileAccount } from "@/components/shell/account";
import { useCommandMenu } from "@/components/shell/command-menu-context";
import { LogoMark, Wordmark } from "@/components/shell/logo";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  SheetContent,
} from "@/components/ui/dialog";
import {
  MOBILE_TAB_HREFS,
  NAV_GROUP_LABELS,
  NAV_ITEMS,
  getNavItem,
  isActivePath,
} from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Top bar for small screens. */
export function MobileHeader() {
  const { setOpen } = useCommandMenu();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background px-4 md:hidden">
      <Link
        href="/dashboard"
        aria-label="Stash dashboard"
        className="flex h-10 items-center gap-2.5 rounded-md"
      >
        <LogoMark />
        <Wordmark />
      </Link>
      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Jump to a page"
          className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground"
        >
          <Search className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
        <ThemeToggle />
        <MobileAccount />
      </div>
    </header>
  );
}

/** Bottom tab bar for small screens, with every other page under "More". */
export function MobileTabBar() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const tabs = MOBILE_TAB_HREFS.map(getNavItem);
  const moreActive = !MOBILE_TAB_HREFS.some((href) => isActivePath(pathname, href));

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid h-16 grid-cols-5">
        {tabs.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 text-xs font-medium transition-colors duration-150",
                  active ? "text-foreground" : "text-subtle-foreground hover:text-foreground",
                )}
              >
                <TabIcon active={active}>
                  <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                </TabIcon>
                {item.shortLabel ?? item.label}
              </Link>
            </li>
          );
        })}
        <li>
          <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
            <DialogTrigger
              className={cn(
                "flex h-full w-full flex-col items-center justify-center gap-1 text-xs font-medium transition-colors duration-150",
                moreActive ? "text-foreground" : "text-subtle-foreground hover:text-foreground",
              )}
            >
              <TabIcon active={moreActive}>
                <Ellipsis className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </TabIcon>
              More
            </DialogTrigger>
            <SheetContent>
              <div className="px-4 pt-3 pb-2">
                <DialogTitle className="font-display text-lg font-semibold tracking-[-0.02em]">
                  All pages
                </DialogTitle>
                <DialogDescription className="sr-only">
                  Navigate to any page in Stash.
                </DialogDescription>
              </div>
              <MoreList pathname={pathname} onNavigate={() => setMoreOpen(false)} />
            </SheetContent>
          </Dialog>
        </li>
      </ul>
    </nav>
  );
}

function TabIcon({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150",
        active && "bg-lilac-soft text-lilac-ink",
      )}
    >
      {children}
    </span>
  );
}

function MoreList({ pathname, onNavigate }: { pathname: string | null; onNavigate: () => void }) {
  const groups = (["main", "learn", "more"] as const).map((group) => ({
    group,
    label: NAV_GROUP_LABELS[group],
    items: NAV_ITEMS.filter((item) => item.group === group),
  }));
  return (
    <nav aria-label="All pages" className="px-2 pb-2">
      {groups.map(({ group, label, items }) => (
        <div key={group} className="pt-2">
          {label ? (
            <p className="px-3 pt-2 pb-1 text-xs font-medium text-subtle-foreground">{label}</p>
          ) : null}
          <ul>
            {items.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-11 items-center gap-3 rounded-md px-3 text-base transition-colors duration-150",
                      active
                        ? "bg-accent font-medium text-foreground"
                        : "text-muted-foreground hover:bg-accent",
                    )}
                  >
                    <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    {item.label}
                    {item.comingSoon ? (
                      <Badge tone="lilac" className="ml-auto">
                        Coming soon
                      </Badge>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
