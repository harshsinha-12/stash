"use client";

import * as React from "react";

import type { ResourceCard } from "@/lib/capture/types";

/** First check soon after saving (the post-save fetch usually takes a second or two). */
export const FIRST_POLL_MS = 1200;
export const MAX_POLL_MS = 5000;
/** After this, stop asking; the scheduled worker still finishes the job. */
export const POLL_WINDOW_MS = 3 * 60 * 1000;

export function nextPollDelay(attempt: number) {
  return Math.min(Math.round(FIRST_POLL_MS * 1.4 ** attempt), MAX_POLL_MS);
}

/**
 * Re-reads cards whose metadata is still pending until they settle. Polling
 * (not a Server Action, which would queue behind other actions) pauses while
 * the tab is hidden and resumes when it's visible again.
 */
export function usePendingRefresh({
  ids,
  load,
  onCards,
}: {
  ids: string[];
  load: (ids: string[]) => Promise<ResourceCard[]>;
  onCards: (cards: ResourceCard[]) => void;
}) {
  const key = ids.join(",");
  const latest = React.useRef({ load, onCards });
  React.useEffect(() => {
    latest.current = { load, onCards };
  });
  const [visibleTick, setVisibleTick] = React.useState(0);

  React.useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === "visible") setVisibleTick((tick) => tick + 1);
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  React.useEffect(() => {
    if (!key) return;
    const pending = key.split(",");
    const started = Date.now();
    let attempt = 0;
    let timer: number | undefined;
    let cancelled = false;

    async function poll() {
      if (cancelled) return;
      if (document.visibilityState === "hidden") return; // resumes on visibilitychange
      try {
        const cards = await latest.current.load(pending);
        if (!cancelled && cards.length > 0) latest.current.onCards(cards);
      } catch {
        // Network hiccup: keep trying on the normal schedule.
      }
      schedule();
    }

    function schedule() {
      if (cancelled || Date.now() - started > POLL_WINDOW_MS) return;
      timer = window.setTimeout(poll, nextPollDelay(attempt++));
    }

    schedule();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [key, visibleTick]);
}

/** Default loader: the cards endpoint, scoped to the signed-in user by RLS. */
export async function fetchResourceCards(ids: string[]): Promise<ResourceCard[]> {
  const response = await fetch(`/api/resources?ids=${encodeURIComponent(ids.join(","))}`, {
    cache: "no-store",
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Could not refresh links (${response.status}).`);
  const body = (await response.json()) as { cards?: ResourceCard[] };
  return body.cards ?? [];
}
