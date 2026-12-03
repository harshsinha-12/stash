import type * as React from "react";

import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  badge,
  className,
}: {
  title: string;
  description?: string;
  badge?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("mb-8 flex flex-col gap-2", className)}>
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-[-0.025em]">{title}</h1>
        {badge}
      </div>
      {description ? (
        <p className="max-w-prose text-base text-muted-foreground">{description}</p>
      ) : null}
    </header>
  );
}
