import { CircleAlert } from "lucide-react";
import type * as React from "react";

import { cn } from "@/lib/utils";

export type FieldControlProps = {
  id: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
};

/**
 * Label, control and one line underneath: the error when there is one,
 * otherwise the hint. The control receives the ids it needs for a11y.
 */
export function Field({
  id,
  label,
  hint,
  error,
  action,
  className,
  children,
}: {
  id: string;
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | null;
  /** Shown at the end of the label row, e.g. a "Forgot password?" link. */
  action?: React.ReactNode;
  className?: string;
  children: (control: FieldControlProps) => React.ReactNode;
}) {
  const messageId = `${id}-message`;
  const message = error ?? hint;
  return (
    <div data-slot="field" className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex min-h-5 items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
        </label>
        {action}
      </div>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": message ? messageId : undefined,
      })}
      {message ? (
        <p
          id={messageId}
          className={cn(
            "flex items-start gap-1.5 text-sm",
            error ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {error ? (
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
          ) : null}
          <span>{message}</span>
        </p>
      ) : null}
    </div>
  );
}
