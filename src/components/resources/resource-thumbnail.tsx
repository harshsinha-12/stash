"use client";

import * as React from "react";

import type { ContentType } from "@/lib/capture/types";
import { cn } from "@/lib/utils";

import { TYPE_META } from "./type-meta";

const COVER_CLASSES = {
  lilac: "bg-lilac-soft text-lilac-ink",
  mint: "bg-mint-soft text-mint-ink",
  peach: "bg-peach-soft text-peach-ink",
  sky: "bg-sky-soft text-sky-ink",
  neutral: "bg-muted text-muted-foreground",
} as const;

/**
 * A card's image. Remote images load straight from the publisher as plain
 * <img> (no referrer, lazy), never through our servers. Without an image, or
 * when it fails to load, a quiet generated cover stands in: the type icon on
 * a faint dot grid, with the site underneath when there's room.
 */
export function ResourceThumbnail({
  src,
  contentType,
  label,
  pending = false,
  className,
}: {
  src: string | null;
  contentType: ContentType;
  /** Small caption on the generated cover, e.g. the domain. */
  label?: string;
  pending?: boolean;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = React.useState<string | null>(null);
  const meta = TYPE_META[contentType];
  const Icon = meta.icon;
  const showImage = Boolean(src) && failedSrc !== src;
  const imageVisible = showImage && loadedSrc === src;

  // An image can finish loading before hydration, when onLoad never fires.
  // decode() settles either way: resolved when it's usable, rejected when broken.
  const imageRef = React.useCallback(
    (node: HTMLImageElement | null) => {
      if (!node?.complete || !src) return;
      node.decode().then(
        () => setLoadedSrc(src),
        () => setFailedSrc(src),
      );
    },
    [src],
  );

  return (
    <div
      data-slot="resource-thumbnail"
      aria-hidden="true"
      className={cn(
        "relative isolate overflow-hidden",
        pending ? "bg-muted" : COVER_CLASSES[meta.tone ?? "neutral"],
        className,
      )}
    >
      {pending ? (
        <div className="absolute inset-0 animate-pulse bg-muted" />
      ) : (
        <div
          className={cn(
            "absolute inset-0 flex flex-col items-center justify-center gap-2 transition-opacity duration-300",
            imageVisible && "opacity-0",
          )}
        >
          <div className="absolute inset-0 bg-[radial-gradient(currentColor_1px,transparent_1px)] [background-size:14px_14px] opacity-[0.09]" />
          <span className="relative flex size-9 items-center justify-center rounded-md bg-card/80 shadow-xs ring-1 ring-current/10 dark:bg-card/60">
            <Icon className="size-4" strokeWidth={1.75} />
          </span>
          {label ? (
            <span className="relative hidden max-w-[80%] truncate font-mono text-[10px] tracking-[0.12em] uppercase opacity-70 sm:block">
              {label}
            </span>
          ) : null}
        </div>
      )}
      {showImage && src ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary publisher hosts; next/image would proxy and need an allowlist.
        <img
          ref={imageRef}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailedSrc(src)}
          className={cn(
            "absolute inset-0 size-full object-cover transition-[opacity,filter] duration-300 ease-out",
            // Publisher images are often white; soften them on dark cards until the card is in use.
            "dark:brightness-90 dark:group-focus-within:brightness-100 dark:group-hover:brightness-100",
            imageVisible ? "opacity-100" : "opacity-0",
          )}
        />
      ) : null}
    </div>
  );
}
