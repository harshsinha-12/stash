import { ArrowUpRight } from "lucide-react";
import type * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Link to another site. Always opens in a new tab without giving the target
 * page a handle on this window or leaking the referrer.
 */
export function ExternalLink({
  href,
  children,
  className,
  showIcon = true,
  ...props
}: Omit<React.ComponentProps<"a">, "target" | "rel"> & { href: string; showIcon?: boolean }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-1 font-medium text-foreground underline decoration-border-strong underline-offset-4 transition-colors duration-150 hover:decoration-foreground",
        className,
      )}
      {...props}
    >
      {children}
      {showIcon ? (
        <ArrowUpRight className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
      ) : null}
      <span className="sr-only">, opens in a new tab</span>
    </a>
  );
}
