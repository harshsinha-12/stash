import type { LucideIcon } from "lucide-react";
import type * as React from "react";

import { TONE_CLASSES, type Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";

/**
 * Friendly placeholder for a view with nothing in it yet: one icon, one
 * title, one helpful line and an optional next step.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  tone = "lilac",
  size = "page",
  className,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  tone?: Tone;
  size?: "page" | "compact";
  className?: string;
}) {
  const page = size === "page";
  // Compact states sit inside a titled panel, so they are one level deeper.
  const Heading = page ? "h2" : "h3";
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col",
        page
          ? "min-h-80 items-center justify-center rounded-lg border border-dashed border-border-strong px-6 py-16 text-center"
          : "items-start",
        className,
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center rounded-md",
          page ? "size-10" : "size-8",
          TONE_CLASSES[tone].chip,
        )}
      >
        <Icon className={page ? "size-5" : "size-4"} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <Heading
        className={cn(
          "font-semibold tracking-[-0.015em]",
          page ? "mt-4 text-base" : "mt-3 text-sm",
        )}
      >
        {title}
      </Heading>
      <p className={cn("mt-1 text-sm text-muted-foreground", page && "max-w-sm")}>{description}</p>
      {action ? <div className={page ? "mt-6" : "mt-4"}>{action}</div> : null}
    </div>
  );
}
