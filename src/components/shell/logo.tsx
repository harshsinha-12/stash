import { cn } from "@/lib/utils";

/** The Stash mark: an ink tile holding the lilac "dot" from the wordmark. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn("size-6 shrink-0", className)}
      fill="none"
    >
      <rect width="24" height="24" rx="7" className="fill-primary" />
      <path
        d="M15.2 8.6c-.5-1-1.6-1.6-3-1.6-1.8 0-3 .9-3 2.3 0 3.1 6.2 1.7 6.2 5 0 1.5-1.4 2.6-3.4 2.6-1.6 0-2.8-.7-3.3-1.9"
        className="stroke-primary-foreground"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="18.2" cy="17.4" r="1.9" className="fill-lilac" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "font-display text-lg leading-none font-semibold tracking-[-0.03em] text-foreground",
        className,
      )}
    >
      stash<span className="text-brand">.</span>
    </span>
  );
}
