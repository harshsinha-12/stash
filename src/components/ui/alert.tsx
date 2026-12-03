import { CircleAlert, CircleCheck, Info } from "lucide-react";
import type * as React from "react";

import { cn } from "@/lib/utils";

const TONES = {
  error: {
    icon: CircleAlert,
    className: "bg-destructive/[0.07] text-destructive dark:bg-destructive/10",
  },
  info: { icon: Info, className: "bg-sky-soft text-sky-ink" },
  success: { icon: CircleCheck, className: "bg-mint-soft text-mint-ink" },
} as const;

export type AlertTone = keyof typeof TONES;

/** A one-line, softly tinted message above a form. Errors are announced. */
export function Alert({
  tone,
  className,
  children,
}: {
  tone: AlertTone;
  className?: string;
  children: React.ReactNode;
}) {
  const { icon: Icon, className: toneClass } = TONES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      data-slot="alert"
      data-tone={tone}
      className={cn(
        "flex items-start gap-2.5 rounded-md px-3 py-2.5 text-sm",
        "animate-in duration-200 fade-in-0 slide-in-from-top-1",
        toneClass,
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
