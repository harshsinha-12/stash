import type * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Shared look for text fields. 16 px text on small screens stops iOS from
 * zooming on focus; 14 px from `md` up matches the rest of the UI.
 */
const fieldFrame = [
  "rounded-md border border-input bg-card shadow-xs",
  "transition-[border-color,box-shadow] duration-150 ease-out",
  "hover:border-border-strong",
].join(" ");

const fieldText =
  "text-base text-foreground placeholder:text-subtle-foreground md:text-sm disabled:cursor-not-allowed";

function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      data-slot="input"
      className={cn(
        fieldFrame,
        fieldText,
        "h-10 w-full min-w-0 px-3 outline-none focus-visible:outline-none",
        "focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/15",
        "aria-[invalid=true]:border-destructive/60 aria-[invalid=true]:focus-visible:border-destructive aria-[invalid=true]:focus-visible:ring-destructive/15",
        "disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}

/**
 * A text field with leading and/or trailing adornments (an "@" prefix, a
 * status icon, a show-password button). The frame takes the focus ring.
 */
function InputGroup({
  className,
  prefix,
  suffix,
  ...props
}: Omit<React.ComponentProps<"input">, "prefix"> & {
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
}) {
  return (
    <div
      data-slot="input-group"
      className={cn(
        fieldFrame,
        "flex h-10 w-full min-w-0 items-center",
        "focus-within:border-ring focus-within:ring-4 focus-within:ring-ring/15",
        "has-[input[aria-invalid=true]]:border-destructive/60 has-[input[aria-invalid=true]]:focus-within:border-destructive has-[input[aria-invalid=true]]:focus-within:ring-destructive/15",
        "has-[input:disabled]:opacity-60",
        className,
      )}
    >
      {prefix ? (
        <span className="flex h-full shrink-0 items-center pr-0.5 pl-3 text-base text-subtle-foreground select-none md:text-sm">
          {prefix}
        </span>
      ) : null}
      <input
        data-slot="input"
        className={cn(
          fieldText,
          "h-full min-w-0 flex-1 bg-transparent outline-none focus-visible:outline-none",
          prefix ? "pl-0.5" : "pl-3",
          suffix ? "pr-1" : "pr-3",
        )}
        {...props}
      />
      {suffix ? <span className="flex h-full shrink-0 items-center pr-1.5">{suffix}</span> : null}
    </div>
  );
}

export { Input, InputGroup };
