"use client";

import { CircleAlert, LoaderCircle, Pencil, RotateCw } from "lucide-react";
import * as React from "react";

import { ResourceCard } from "@/components/resources/resource-card";
import { Button } from "@/components/ui/button";
import { displayTitle, durationLabel } from "@/lib/capture/display";
import type { ResourceCard as ResourceCardData } from "@/lib/capture/types";
import { cn } from "@/lib/utils";

export type CardView = ResourceCardData & {
  /** Shown before the server has confirmed the save. */
  draft?: boolean;
  /** Changes when the card should briefly draw attention (just saved again). */
  flashKey?: number;
  retrying?: boolean;
};

/**
 * A card as the capture flow shows it: the shared ResourceCard plus metadata
 * status (saving, fetching, limited preview, failed with retry) and an edit
 * control. It reads well at every stage.
 */
export function CaptureCard({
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
  const pending = Boolean(card.draft) || card.metadataStatus === "pending";
  const highlighted = useFlash(card.flashKey);

  return (
    <ResourceCard
      resource={card}
      pending={pending}
      highlighted={highlighted}
      data-status={card.draft ? "saving" : card.metadataStatus}
      className={className}
      footer={metadataStatus({ card, onRetry, onEdit })}
      actions={
        onEdit && !card.draft ? (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => onEdit(card)}
            aria-label={`Edit details for ${displayTitle(card)}`}
            className="size-7 rounded-md bg-card/90 backdrop-blur-sm sm:border sm:border-border sm:shadow-xs"
          >
            <Pencil className="size-3.5" strokeWidth={1.75} />
          </Button>
        ) : null
      }
    />
  );
}

/** The footer line for a card's metadata status; null when there's nothing to say. */
export function metadataStatus({
  card,
  onRetry,
  onEdit,
}: {
  card: CardView;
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
  if (card.metadataStatus === "pending") {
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

  const duration = durationLabel(card);
  return duration ? <span>{duration}</span> : null;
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
