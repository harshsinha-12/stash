import type * as React from "react";

import { TONE_CLASSES, type Tone } from "@/lib/tones";
import { cn } from "@/lib/utils";

/** A titled bento cell. Neutral by default; `tone` gives it a soft pastel wash. */
export function Panel({
  title,
  meta,
  tone,
  className,
  children,
}: {
  title: string;
  meta?: React.ReactNode;
  tone?: Tone;
  className?: string;
  children: React.ReactNode;
}) {
  const id = `panel-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "flex flex-col rounded-lg p-5",
        tone ? TONE_CLASSES[tone].soft : "border border-border bg-card shadow-xs",
        className,
      )}
    >
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 id={id} className="text-base font-semibold tracking-[-0.015em]">
          {title}
        </h2>
        {meta}
      </div>
      <div className="mt-4 flex flex-1 flex-col">{children}</div>
    </section>
  );
}
