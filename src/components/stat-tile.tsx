import type { LucideIcon } from "lucide-react";
import type * as React from "react";

import { TONE_CLASSES, type Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";

/** One headline number. Render inside a <dl> (see StatGrid). */
export function StatTile({
  label,
  value,
  icon: Icon,
  tone,
  className,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  tone: Tone;
  className?: string;
}) {
  const toneClasses = TONE_CLASSES[tone];
  return (
    <div
      data-slot="stat-tile"
      className={cn("flex flex-col rounded-lg p-4", toneClasses.soft, className)}
    >
      <dt className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
        {label}
        <Icon
          className={cn("size-4 shrink-0", toneClasses.ink)}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </dt>
      <dd className="mt-6 font-display text-2xl font-medium tracking-[-0.02em] text-foreground tabular-nums">
        {new Intl.NumberFormat("en").format(value)}
      </dd>
    </div>
  );
}

export function StatGrid({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <dl className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>{children}</dl>;
}
