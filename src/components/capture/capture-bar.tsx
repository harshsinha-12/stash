"use client";

import { CircleAlert, Link2, LoaderCircle } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { useModifierKeyLabel } from "@/lib/use-platform";
import { cn } from "@/lib/utils";

export type CaptureMessage = { tone: "neutral" | "error" | "success"; text: string };

const MAX_VISIBLE_LINES = 8;

/**
 * The universal input: one link or a whole pasted list. Enter saves,
 * Shift+Enter adds a line, and the field grows with what's pasted.
 */
export function CaptureBar({
  value,
  onValueChange,
  onSubmit,
  linkCount,
  busy = false,
  message,
  inputRef,
  className,
}: {
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: () => void;
  /** Valid links detected in `value`, for the button label. */
  linkCount: number;
  busy?: boolean;
  message: CaptureMessage | null;
  inputRef?: React.Ref<HTMLTextAreaElement>;
  className?: string;
}) {
  const id = React.useId();
  const messageId = `${id}-message`;
  const localRef = React.useRef<HTMLTextAreaElement>(null);
  const modifier = useModifierKeyLabel();
  const multiline = value.includes("\n");
  const error = message?.tone === "error";

  React.useImperativeHandle(inputRef, () => localRef.current as HTMLTextAreaElement);

  // Grow with the content up to a few lines, then scroll.
  React.useLayoutEffect(() => {
    const node = localRef.current;
    if (!node) return;
    node.style.height = "auto";
    const lineHeight = 24;
    const max = lineHeight * MAX_VISIBLE_LINES;
    node.style.height = `${Math.min(node.scrollHeight, max)}px`;
    node.style.overflowY = node.scrollHeight > max ? "auto" : "hidden";
  }, [value]);

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!busy) onSubmit();
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) onSubmit();
      }}
      noValidate
      aria-label="Save links"
      className={cn("w-full", className)}
    >
      <label htmlFor={id} className="sr-only">
        Link to save
      </label>
      <div
        className={cn(
          "flex gap-3 rounded-lg border bg-card py-1.5 pr-1.5 pl-4 shadow-sm",
          "transition-[border-color,box-shadow] duration-150 ease-out focus-within:ring-4",
          multiline ? "items-end" : "items-center",
          error
            ? "border-destructive/60 focus-within:border-destructive focus-within:ring-destructive/15"
            : "border-border focus-within:border-ring focus-within:ring-ring/15 hover:border-border-strong",
        )}
      >
        <Link2
          className={cn("size-4 shrink-0 text-subtle-foreground", multiline && "mb-2.5")}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <textarea
          ref={localRef}
          id={id}
          rows={1}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Paste a link, or a few"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
          aria-invalid={error || undefined}
          aria-describedby={messageId}
          className={cn(
            "min-h-9 min-w-0 flex-1 resize-none bg-transparent py-1.5 text-base leading-6 text-foreground outline-none",
            "placeholder:text-subtle-foreground focus-visible:outline-none",
            "scrollbar-quiet",
          )}
        />
        <div className="flex shrink-0 items-center gap-2">
          {linkCount > 1 ? (
            <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">
              {linkCount} links
            </span>
          ) : null}
          <Button type="submit" variant="primary" size="md" disabled={busy}>
            {busy ? (
              <LoaderCircle className="size-4 animate-spin" strokeWidth={2} aria-hidden="true" />
            ) : null}
            {linkCount > 1 ? `Save ${linkCount}` : "Save"}
          </Button>
        </div>
      </div>

      <div className="mt-3 flex min-h-5 items-start justify-between gap-4 px-1">
        <p
          id={messageId}
          role="status"
          aria-live="polite"
          className={cn(
            "flex min-w-0 items-start gap-1.5 text-sm",
            message?.tone === "error"
              ? "text-destructive"
              : message?.tone === "success"
                ? "text-foreground"
                : "text-muted-foreground",
          )}
        >
          {error ? (
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
          ) : null}
          <span>
            {message?.text ??
              "Articles, videos, papers, repos and posts. One link per line works too."}
          </span>
        </p>
        <p className="hidden shrink-0 items-center gap-2 text-xs text-subtle-foreground md:flex">
          <span>Quick save</span>
          <KbdGroup>
            <Kbd>{modifier}</Kbd>
            <Kbd>⇧</Kbd>
            <Kbd>V</Kbd>
          </KbdGroup>
        </p>
      </div>
    </form>
  );
}
