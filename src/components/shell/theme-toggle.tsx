"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { cn } from "@/lib/utils";

/**
 * Switches between light and dark. Icons and labels swap with CSS `dark:`
 * classes, so server and client markup match and nothing flickers.
 */
export function ThemeToggle({
  className,
  showLabel = false,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <button
      type="button"
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className={cn(
        "inline-flex items-center gap-3 rounded-md text-muted-foreground transition-colors duration-150 hover:bg-foreground/[0.05] hover:text-foreground",
        showLabel ? "h-8 px-2 text-sm font-medium" : "size-9 justify-center",
        className,
      )}
    >
      <span className="relative size-4 shrink-0">
        <Sun
          className="absolute inset-0 size-4 scale-100 rotate-0 transition-transform duration-200 ease-out dark:scale-0 dark:-rotate-90"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <Moon
          className="absolute inset-0 size-4 scale-0 rotate-90 transition-transform duration-200 ease-out dark:scale-100 dark:rotate-0"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </span>
      {showLabel ? (
        <span className="truncate" data-slot="label">
          <span className="dark:hidden">Dark mode</span>
          <span className="hidden dark:inline">Light mode</span>
        </span>
      ) : null}
    </button>
  );
}
