"use client";

import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type * as React from "react";

import { SidebarAccount } from "@/components/shell/account";
import { useCommandMenu } from "@/components/shell/command-menu-context";
import { LogoMark, Wordmark } from "@/components/shell/logo";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  NAV_GROUP_LABELS,
  NAV_ITEMS,
  isActivePath,
  type NavGroup,
  type NavItem,
} from "@/lib/navigation";
import { useSidebarCollapsed } from "@/lib/sidebar-state";
import { useModifierKeyLabel } from "@/lib/use-platform";
import { cn } from "@/lib/utils";

const GROUP_ORDER: NavGroup[] = ["main", "learn", "more"];

/** Desktop and tablet navigation. Hidden below `md`, where MobileNav takes over. */
export function Sidebar() {
  const pathname = usePathname();
  const { collapsed, toggle } = useSidebarCollapsed();
  const { setOpen } = useCommandMenu();
  const modifier = useModifierKeyLabel();

  return (
    <aside
      aria-label="Sidebar"
      className={cn(
        "sticky top-0 hidden h-dvh w-62 shrink-0 flex-col border-r border-border bg-sidebar md:flex",
        "transition-[width] duration-200 ease-out rail:w-16",
      )}
    >
      <div className="flex h-14 shrink-0 items-center px-3">
        <Link
          href="/dashboard"
          aria-label="Stash dashboard"
          className="flex h-10 items-center gap-2.5 rounded-md px-2 rail:mx-auto rail:px-2"
        >
          <LogoMark />
          <Wordmark className="rail:hidden" />
        </Link>
      </div>

      <div className="px-3 pb-2">
        <SidebarTooltip label="Jump to" hint={`${modifier} K`}>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={cn(
              "flex h-9 w-full items-center gap-3 rounded-md border border-border bg-card px-2 text-sm text-muted-foreground shadow-xs",
              "transition-colors duration-150 hover:border-border-strong hover:text-foreground",
              "rail:mx-auto rail:size-9 rail:justify-center rail:px-0",
            )}
          >
            <Search className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="rail:sr-only">Jump to…</span>
            <KbdGroup className="ml-auto rail:hidden" aria-hidden="true">
              <Kbd>{modifier}</Kbd>
              <Kbd>K</Kbd>
            </KbdGroup>
          </button>
        </SidebarTooltip>
      </div>

      <nav
        aria-label="Main"
        className="scrollbar-quiet flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-3"
      >
        {GROUP_ORDER.map((group) => {
          const items = NAV_ITEMS.filter((item) => item.group === group);
          const label = NAV_GROUP_LABELS[group];
          return (
            <div key={group} className="flex flex-col gap-0.5">
              {label ? (
                <>
                  <p className="px-2 pt-5 pb-1.5 text-xs font-medium text-subtle-foreground rail:hidden">
                    {label}
                  </p>
                  <div
                    aria-hidden="true"
                    className="mx-auto my-2 hidden h-px w-5 bg-border rail:block"
                  />
                </>
              ) : (
                <div className="h-2" aria-hidden="true" />
              )}
              <ul className="flex flex-col gap-0.5">
                {items.map((item) => (
                  <li key={item.href}>
                    <SidebarLink item={item} active={isActivePath(pathname, item.href)} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-border px-3 pt-3">
        <SidebarAccount />
      </div>

      <div className="flex shrink-0 items-center gap-1 px-3 pt-1 pb-3 rail:flex-col">
        <ThemeToggle showLabel className="min-w-0 flex-1 rail:hidden" />
        <ThemeToggle className="hidden rail:inline-flex" />
        <SidebarTooltip label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className="hidden size-8 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground lg:inline-flex"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </SidebarTooltip>
      </div>
    </aside>
  );
}

function SidebarLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <SidebarTooltip label={item.comingSoon ? `${item.label} (coming soon)` : item.label}>
      <Link
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex h-8 items-center gap-3 rounded-md px-2 text-sm font-medium",
          "transition-colors duration-150",
          active
            ? "text-foreground"
            : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground",
          "rail:mx-auto rail:size-9 rail:justify-center rail:px-0",
        )}
      >
        {active ? (
          <motion.span
            layoutId="sidebar-active-item"
            aria-hidden="true"
            className="absolute inset-0 rounded-md bg-card shadow-xs ring-1 ring-border dark:bg-accent dark:ring-transparent"
          />
        ) : null}
        <Icon className="relative size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className="relative truncate rail:sr-only">{item.label}</span>
        {item.comingSoon ? (
          <Badge tone="lilac" className="relative ml-auto rail:hidden">
            Coming soon
          </Badge>
        ) : null}
      </Link>
    </SidebarTooltip>
  );
}

/** Tooltip that only shows while the sidebar is an icon rail. */
function SidebarTooltip({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" className="hidden items-center gap-2 rail:flex">
        {label}
        {hint ? <span className="text-primary-foreground/60">{hint}</span> : null}
      </TooltipContent>
    </Tooltip>
  );
}
