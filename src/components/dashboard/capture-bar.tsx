"use client";

import { Link2 } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { parseSaveableUrl } from "@/lib/url";
import { cn } from "@/lib/utils";

type Status =
  { kind: "idle" } | { kind: "error"; message: string } | { kind: "valid"; host: string };

/**
 * Universal link input. Validation runs locally; saving is not connected
 * yet, so a valid link is acknowledged and nothing is stored.
 */
export function CaptureBar({ className }: { className?: string }) {
  const [value, setValue] = React.useState("");
  const [status, setStatus] = React.useState<Status>({ kind: "idle" });
  const inputId = React.useId();
  const messageId = `${inputId}-message`;

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = parseSaveableUrl(value);
    setStatus(
      result.ok
        ? { kind: "valid", host: result.url.hostname }
        : { kind: "error", message: result.error },
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className={cn("w-full", className)}
      aria-label="Save a link"
    >
      <label htmlFor={inputId} className="sr-only">
        Link to save
      </label>
      <div
        className={cn(
          "flex h-12 items-center gap-3 rounded-lg border bg-card pr-1.5 pl-4 shadow-sm transition-[border-color,box-shadow] duration-150",
          "focus-within:ring-4",
          status.kind === "error"
            ? "border-destructive/60 focus-within:border-destructive focus-within:ring-destructive/15"
            : "border-border focus-within:border-ring focus-within:ring-ring/15 hover:border-border-strong",
        )}
      >
        <Link2
          className="size-4 shrink-0 text-subtle-foreground"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste a link to save"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            if (status.kind !== "idle") setStatus({ kind: "idle" });
          }}
          aria-invalid={status.kind === "error" || undefined}
          aria-describedby={messageId}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-subtle-foreground focus-visible:outline-none"
        />
        <Button type="submit" variant="primary" size="md">
          Save
        </Button>
      </div>
      <p
        id={messageId}
        role={status.kind === "idle" ? undefined : "status"}
        aria-live="polite"
        className={cn(
          "mt-3 min-h-5 px-1 text-sm",
          status.kind === "error" ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {status.kind === "error"
          ? status.message
          : status.kind === "valid"
            ? `${status.host} looks good. Saving isn't switched on yet, so nothing was stored.`
            : "Articles, courses, papers, videos, repos and posts. Any public link works."}
      </p>
    </form>
  );
}
