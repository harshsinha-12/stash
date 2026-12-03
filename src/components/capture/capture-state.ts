import type { CaptureResult, ResourceCard } from "@/lib/capture/types";
import type { ParsedLink } from "@/lib/capture/url";
import { classifyUrl } from "@/lib/enrichment/classify";

import type { CardView } from "./resource-card";

/** An optimistic URL-only card, shown until the server confirms the save. */
export function draftCard(link: ParsedLink, now = new Date()): CardView {
  return {
    id: `draft:${link.normalizedUrl}`,
    url: link.url,
    normalizedUrl: link.normalizedUrl,
    domain: link.domain,
    title: null,
    description: null,
    siteName: null,
    thumbnailUrl: null,
    faviconUrl: null,
    author: null,
    publishedAt: null,
    contentType: classifyUrl(new URL(link.url)) ?? "other",
    estimatedMinutes: null,
    metadataStatus: "pending",
    createdAt: now.toISOString(),
    draft: true,
  };
}

/**
 * Puts confirmed cards first, in paste order, replacing their drafts. Links
 * that were already saved move to the top and flash so they're easy to spot.
 */
export function mergeCaptured(
  previous: CardView[],
  items: Extract<CaptureResult, { ok: true }>["items"],
  flashKey: number,
): CardView[] {
  const urls = new Set(items.map((item) => item.normalizedUrl));
  const rest = previous.filter((card) => !urls.has(card.normalizedUrl));
  const confirmed = items.map(({ isNew, ...card }): CardView => {
    const before = previous.find((existing) => existing.normalizedUrl === card.normalizedUrl);
    return {
      ...card,
      flashKey: isNew ? undefined : flashKey,
      retrying: before?.retrying,
    };
  });
  return [...confirmed, ...rest];
}

export function withoutDrafts(cards: CardView[], urls: Set<string>) {
  return cards.filter((card) => !(card.draft && urls.has(card.normalizedUrl)));
}

/** Applies fresh rows from the server, keeping each card's place and UI flags. */
export function applyRefreshed(previous: CardView[], fresh: ResourceCard[]): CardView[] {
  if (fresh.length === 0) return previous;
  const byId = new Map(fresh.map((card) => [card.id, card]));
  return previous.map((card) => {
    const next = byId.get(card.id);
    return next ? { ...card, ...next, retrying: false } : card;
  });
}

function plural(count: number, one: string, many: string) {
  return count === 1 ? one : many.replace("#", String(count));
}

/** The one-line confirmation under the capture bar. */
export function captureSummary(result: Extract<CaptureResult, { ok: true }>): string {
  const saved = result.items.filter((item) => item.isNew).length;
  const existing = result.items.length - saved;
  const skipped = result.rejected.length;

  const parts: string[] = [];
  if (saved > 0) parts.push(plural(saved, "Saved. Fetching the details now.", "Saved # links."));
  if (existing > 0) {
    parts.push(
      saved > 0
        ? plural(existing, "1 was already in your stash.", "# were already in your stash.")
        : plural(existing, "Already in your stash.", "All # were already in your stash."),
    );
  }
  if (skipped > 0) {
    parts.push(
      plural(skipped, "Skipped 1 line that isn't a link.", "Skipped # lines that aren't links."),
    );
  }
  return parts.join(" ");
}
