"use client";

import * as React from "react";

import { displayTitle, durationLabel, sourceLabel } from "@/lib/capture/display";
import type { ResourceCard as ResourceCardData } from "@/lib/capture/types";
import { TONE_CLASSES } from "@/lib/tones";
import { cn } from "@/lib/utils";

import { ResourceThumbnail } from "./resource-thumbnail";
import { TYPE_META } from "./type-meta";

/**
 * One saved link: image, source and type, title (opens the link in a new
 * tab), description and a footer line. Presentational only: callers add
 * status or controls through `footer` and `actions`. While `pending`, missing
 * parts show as calm skeletons and the link itself stands in for the title.
 */
export function ResourceCard({
  resource,
  pending = false,
  highlighted = false,
  footer,
  actions,
  className,
  ...props
}: Omit<React.ComponentProps<"article">, "children" | "resource"> & {
  resource: ResourceCardData;
  pending?: boolean;
  /** Draw attention for a moment, e.g. when a saved link is saved again. */
  highlighted?: boolean;
  /** Replaces the default footer (reading or watch time). */
  footer?: React.ReactNode;
  /** Controls in the top-right corner; revealed on hover where hover exists. */
  actions?: React.ReactNode;
}) {
  const titleId = React.useId();
  const meta = TYPE_META[resource.contentType];
  const TypeIcon = meta.icon;
  const title = displayTitle(resource);
  const footerContent = footer === undefined ? durationLabel(resource) : footer;

  return (
    <article
      aria-labelledby={titleId}
      aria-busy={pending || undefined}
      className={cn(
        "group relative flex min-w-0 gap-3 rounded-lg border border-border bg-card p-3 shadow-xs",
        "transition-[border-color,box-shadow] duration-200 ease-out",
        "hover:border-border-strong hover:shadow-sm",
        "sm:flex-col sm:gap-0 sm:p-0",
        highlighted && "border-ring/60 ring-4 ring-ring/10",
        className,
      )}
      {...props}
    >
      <ResourceThumbnail
        src={resource.thumbnailUrl}
        contentType={resource.contentType}
        label={resource.domain}
        pending={pending && !resource.thumbnailUrl}
        className="size-16 shrink-0 rounded-md sm:aspect-[2/1] sm:size-auto sm:w-full sm:rounded-none sm:rounded-t-[15px]"
      />

      <div className="flex min-w-0 flex-1 flex-col sm:p-4">
        <div className="flex h-5 items-center gap-1.5 pr-8 text-xs text-muted-foreground sm:pr-0">
          <Favicon src={resource.faviconUrl} />
          <span className="truncate">{sourceLabel(resource)}</span>
          <span aria-hidden="true" className="text-subtle-foreground">
            ·
          </span>
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 font-medium",
              meta.tone ? TONE_CLASSES[meta.tone].ink : "text-muted-foreground",
            )}
          >
            <TypeIcon className="size-3" strokeWidth={2} aria-hidden="true" />
            {meta.label}
          </span>
        </div>

        <h3
          id={titleId}
          className={cn(
            // `wrap-anywhere`, not `break-words`: a bare link standing in for a
            // title is one long word, and only `anywhere` stops it from
            // widening the card (and the page) on narrow screens.
            "mt-1.5 line-clamp-2 font-sans text-sm leading-5 tracking-[-0.01em] wrap-anywhere sm:text-base sm:leading-6",
            resource.title ? "font-semibold" : "font-medium",
            pending && !resource.title && "text-muted-foreground",
          )}
        >
          <a
            href={resource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-sm outline-none after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring"
          >
            {title}
            <span className="sr-only">, opens in a new tab</span>
          </a>
        </h3>

        {resource.description ? (
          // `sm:line-clamp-2`, not `line-clamp-2 sm:block`: `block` would undo
          // the clamp's `-webkit-box` and show the whole description.
          <p className="mt-1 hidden text-sm text-muted-foreground sm:line-clamp-2">
            {resource.description}
          </p>
        ) : pending ? (
          <div aria-hidden="true" className="mt-2 hidden flex-col gap-1.5 sm:flex">
            <div className="h-3 w-11/12 animate-pulse rounded-sm bg-muted" />
            <div className="h-3 w-2/3 animate-pulse rounded-sm bg-muted" />
          </div>
        ) : null}

        {footerContent ? (
          <div className="mt-auto flex min-h-7 items-center gap-2 pt-2 text-xs text-muted-foreground sm:pt-3">
            {footerContent}
          </div>
        ) : null}
      </div>

      {actions ? (
        <div
          className={cn(
            "absolute top-2 right-2 z-10 flex items-center gap-1 sm:top-3 sm:right-3",
            "transition-opacity duration-150",
            "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100",
          )}
        >
          {actions}
        </div>
      ) : null}
    </article>
  );
}

function Favicon({ src }: { src: string | null }) {
  const [failed, setFailed] = React.useState(false);
  if (!src || failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny remote icon from the publisher.
    <img
      src={src}
      alt=""
      width={14}
      height={14}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="size-3.5 shrink-0 rounded-[4px] object-contain"
    />
  );
}
