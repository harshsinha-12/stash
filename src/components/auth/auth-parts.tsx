import { MailCheck } from "lucide-react";
import type * as React from "react";

import { cn } from "@/lib/utils";

/** Page title and one helpful line for an auth screen. */
export function AuthHeader({
  title,
  description,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("mb-8", className)}>
      <h1 className="text-2xl font-semibold tracking-[-0.03em]">{title}</h1>
      {description ? <p className="mt-2 text-base text-muted-foreground">{description}</p> : null}
    </header>
  );
}

/** Small mono label with a status dot, e.g. "Private by default". */
export function Eyebrow({
  children,
  tone = "mint",
  className,
}: {
  children: React.ReactNode;
  tone?: "mint" | "lilac" | "peach" | "sky";
  className?: string;
}) {
  const dot = {
    mint: "bg-mint-ink/80 ring-mint-ink/15",
    lilac: "bg-lilac-ink/80 ring-lilac-ink/15",
    peach: "bg-peach-ink/80 ring-peach-ink/15",
    sky: "bg-sky-ink/80 ring-sky-ink/15",
  }[tone];
  return (
    <p
      className={cn(
        "inline-flex items-center gap-2 font-mono text-[11px] leading-4 font-medium tracking-[0.12em] text-muted-foreground uppercase",
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full ring-[3px]", dot)} />
      {children}
    </p>
  );
}

export function OrDivider() {
  return (
    <div className="my-6 flex items-center gap-3" role="separator" aria-label="or">
      <span className="h-px flex-1 bg-border" />
      <span
        aria-hidden="true"
        className="font-mono text-[11px] font-medium tracking-[0.12em] text-subtle-foreground uppercase"
      >
        or
      </span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

/** Shown after a magic link, confirmation or reset email has been sent. */
export function CheckEmail({
  email,
  title = "Check your inbox",
  children,
  actions,
}: {
  email: string;
  title?: string;
  children: React.ReactNode;
  actions: React.ReactNode;
}) {
  return (
    <div className="animate-in duration-200 fade-in-0 slide-in-from-bottom-1">
      <span className="flex size-11 items-center justify-center rounded-lg bg-mint text-mint-ink dark:bg-mint/15">
        <MailCheck className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <h1 className="mt-6 text-2xl font-semibold tracking-[-0.03em]">{title}</h1>
      <p className="mt-2 text-base text-muted-foreground">
        We sent a link to{" "}
        <span className="font-medium [overflow-wrap:anywhere] text-foreground">{email}</span>.{" "}
        {children}
      </p>
      <div className="mt-8 flex flex-col gap-2">{actions}</div>
    </div>
  );
}

/** Inline text link style for auth copy ("Sign in", "Forgot password?"). */
export const textLinkClassName =
  "rounded-sm font-medium text-foreground underline decoration-foreground/25 underline-offset-4 transition-colors duration-150 hover:decoration-foreground";
