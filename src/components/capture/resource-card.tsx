"use client";

import { CircleAlert, LoaderCircle, Pencil, RotateCw } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { displayTitle, durationLabel, sourceLabel } from "@/lib/capture/display";
import type { ResourceCard as ResourceCardData } from "@/lib/capture/types";
import { TONE_CLASSES } from "@/lib/tones";
import { cn } from "@/lib/utils";

import { ResourceThumbnail } from "./resource-thumbnail";
import { TYPE_META } from "./type-meta";

export type CardView = ResourceCardData & {
  /** Shown before the server has confirmed the save. */
  draft?: boolean;
  /** Set when the card should briefly draw attention (just saved again). */
  flashKey?: number;
  retrying?: boolean;
};

/**
 * One saved link. It reads well at every stage: URL-only while metadata is
 * fetched, partial when a site hides its details, failed with a retry.
 */
export function ResourceCard({
  card,
  onEdit,
  onRetry,
  className,
}: {
  card: CardView;
  onEdit?: (card: CardView) => void;
  onRetry?: (card: CardView) => void;
  className?: string;
}) {
  const titleId = React.useId();
  const pending = card.draft || card.metadataStatus === "pending";
  const meta = TYPE_META[card.contentType];
  const TypeIcon = meta.icon;
  const title = displayTitle(card);
  const duration = durationLabel(card);
  const flashing = useFlash(card.flashKey);
  const status = cardStatus({ card, pending, duration, onRetry, onEdit });

  return (
    <article
      aria-labelledby={titleId}
      aria-busy={pending || undefined}
      data-status={card.draft ? "saving" : card.metadataStatus}
      className={cn(
        "group relative flex gap-3 rounded-lg border border-border bg-card p-3 shadow-xs",
        "transition-[border-color,box-shadow] duration-200 ease-out",
        "hover:border-border-strong hover:shadow-sm",
        "sm:flex-col sm:gap-0 sm:p-0",
        flashing && "border-ring/60 ring-4 ring-ring/10",
        className,
      )}
    >
      <ResourceThumbnail
        src={card.thumbnailUrl}
        contentType={card.contentType}
        label={card.domain}
        pending={pending && !card.thumbnailUrl}
        className="size-16 shrink-0 rounded-md sm:aspect-[2/1] sm:size-auto sm:w-full sm:rounded-none sm:rounded-t-[15px]"
      />

      <div className="flex min-w-0 flex-1 flex-col sm:p-4">
        <div className="flex h-5 items-center gap-1.5 pr-8 text-xs text-muted-foreground sm:pr-0">
          <Favicon src={card.faviconUrl} />
          <span className="truncate">{sourceLabel(card)}</span>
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
            "mt-1.5 line-clamp-2 font-sans text-sm leading-5 tracking-[-0.01em] break-words sm:text-base sm:leading-6",
            card.title ? "font-semibold" : "font-medium",
            pending && !card.title && "text-muted-foreground",
          )}
        >
          <a
            href={card.url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-sm outline-none after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring"
          >
            {title}
            <span className="sr-only">, opens in a new tab</span>
          </a>
        </h3>

        {card.description ? (
          <p className="mt-1 line-clamp-2 hidden text-sm text-muted-foreground sm:block">
            {card.description}
          </p>
        ) : pending ? (
          <div aria-hidden="true" className="mt-2 hidden flex-col gap-1.5 sm:flex">
            <div className="h-3 w-11/12 animate-pulse rounded-sm bg-muted" />
            <div className="h-3 w-2/3 animate-pulse rounded-sm bg-muted" />
          </div>
        ) : null}

        {status ? (
          <div className="mt-auto flex min-h-7 items-center gap-2 pt-2 text-xs text-muted-foreground sm:pt-3">
            {status}
          </div>
        ) : null}
      </div>

      {onEdit && !card.draft ? (
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => onEdit(card)}
          aria-label={`Edit details for ${title}`}
          className={cn(
            "absolute top-2 right-2 z-10 size-7 rounded-md bg-card/90 backdrop-blur-sm",
            "sm:top-3 sm:right-3 sm:border sm:border-border sm:shadow-xs",
            "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100",
            "transition-opacity duration-150",
          )}
        >
          <Pencil className="size-3.5" strokeWidth={1.75} />
        </Button>
      ) : null}
    </article>
  );
}

function cardStatus({
  card,
  pending,
  duration,
  onRetry,
  onEdit,
}: {
  card: CardView;
  pending: boolean;
  duration: string | null;
  onRetry?: (card: CardView) => void;
  onEdit?: (card: CardView) => void;
}): React.ReactNode {
  if (card.draft) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <LoaderCircle className="size-3 animate-spin" strokeWidth={2} aria-hidden="true" />
        Saving
      </span>
    );
  }
  if (pending) {
    return (
      <span className="inline-flex items-center gap-2">
        <span aria-hidden="true" className="relative flex size-1.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-sky-ink/50" />
          <span className="relative inline-flex size-1.5 rounded-full bg-sky-ink" />
        </span>
        Fetching details
      </span>
    );
  }

  const title = displayTitle(card);
  const actionClasses = "relative z-10 -my-1 -mr-1.5 ml-auto h-7 gap-1.5 px-2 text-xs";

  if (card.metadataStatus === "failed") {
    return (
      <>
        <span className="inline-flex min-w-0 items-center gap-1.5 text-peach-ink">
          <CircleAlert className="size-3 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span className="truncate">No preview available</span>
        </span>
        {onRetry ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRetry(card)}
            disabled={card.retrying}
            className={actionClasses}
          >
            <RotateCw
              className={cn("size-3", card.retrying && "animate-spin")}
              strokeWidth={2}
              aria-hidden="true"
            />
            {card.retrying ? "Retrying" : "Retry"}
            <span className="sr-only"> fetching details for {title}</span>
          </Button>
        ) : null}
      </>
    );
  }

  // Partial: usually a login wall. Fetching again rarely helps; adding a title does.
  if (card.metadataStatus === "partial" && !card.title) {
    return (
      <>
        <span className="truncate">Limited preview</span>
        {onEdit ? (
          <Button variant="ghost" size="sm" onClick={() => onEdit(card)} className={actionClasses}>
            <Pencil className="size-3" strokeWidth={2} aria-hidden="true" />
            Add details
            <span className="sr-only"> for {title}</span>
          </Button>
        ) : null}
      </>
    );
  }

  return duration ? <span>{duration}</span> : null;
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

/** True for a moment after `key` changes, for a calm "here it is" highlight. */
function useFlash(key: number | undefined) {
  const [expired, setExpired] = React.useState<number | undefined>(undefined);
  React.useEffect(() => {
    if (key === undefined) return;
    const timer = window.setTimeout(() => setExpired(key), 1600);
    return () => window.clearTimeout(timer);
  }, [key]);
  return key !== undefined && expired !== key;
}
