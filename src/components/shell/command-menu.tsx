"use client";

import { CornerDownLeft, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { useCommandMenu } from "@/components/shell/command-menu-context";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { NAV_ITEMS, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/**
 * Filter pages by label or description, best match first: label prefix,
 * then label substring, then description. An empty query returns everything.
 */
export function filterNavItems(query: string, items: readonly NavItem[] = NAV_ITEMS): NavItem[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...items];
  const rank = (item: NavItem) => {
    const label = item.label.toLowerCase();
    if (label.startsWith(needle)) return 0;
    if (label.includes(needle)) return 1;
    if (item.description.toLowerCase().includes(needle)) return 2;
    return -1;
  };
  return items
    .map((item, index) => ({ item, index, score: rank(item) }))
    .filter(({ score }) => score >= 0)
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map(({ item }) => item);
}

/** ⌘K / Ctrl+K "Jump to" menu for moving between pages from the keyboard. */
export function CommandMenu() {
  const { open, setOpen } = useCommandMenu();
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const listId = React.useId();

  const results = filterNavItems(query);
  const active = results[Math.min(activeIndex, results.length - 1)];

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setQuery("");
      setActiveIndex(0);
    }
  }

  function go(item: NavItem) {
    handleOpenChange(false);
    router.push(item.href);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!results.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + results.length) % results.length);
    } else if (event.key === "Enter" && active) {
      event.preventDefault();
      go(active);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogTitle className="sr-only">Jump to a page</DialogTitle>
        <DialogDescription className="sr-only">
          Type to filter pages, use the arrow keys to choose and Enter to open.
        </DialogDescription>
        <div className="flex h-12 items-center gap-3 border-b border-border px-4">
          <Search
            className="size-4 shrink-0 text-muted-foreground"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={active ? `${listId}-${active.href}` : undefined}
            aria-autocomplete="list"
            aria-label="Jump to a page"
            placeholder="Jump to…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onKeyDown}
            className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-subtle-foreground focus-visible:outline-none"
          />
          <Kbd>esc</Kbd>
        </div>
        <ul
          id={listId}
          role="listbox"
          aria-label="Pages"
          className="max-h-[min(360px,50dvh)] overflow-y-auto p-2"
        >
          {results.map((item) => {
            const Icon = item.icon;
            const isActive = item.href === active?.href;
            return (
              <li
                key={item.href}
                id={`${listId}-${item.href}`}
                role="option"
                aria-selected={isActive}
                onMouseMove={() => setActiveIndex(results.indexOf(item))}
                onClick={() => go(item)}
                className={cn(
                  "flex h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-sm",
                  isActive ? "bg-accent text-foreground" : "text-muted-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-medium text-foreground">{item.label}</span>
                <span className="hidden truncate text-subtle-foreground sm:inline">
                  {item.description}
                </span>
                {item.comingSoon ? (
                  <Badge tone="lilac" className="ml-auto">
                    Coming soon
                  </Badge>
                ) : isActive ? (
                  <CornerDownLeft
                    className="ml-auto size-4 shrink-0 text-subtle-foreground"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : null}
              </li>
            );
          })}
          {!results.length ? (
            <li className="px-3 py-8 text-center text-sm text-muted-foreground" role="presentation">
              No pages match “{query.trim()}”.
            </li>
          ) : null}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
