"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import * as React from "react";

import type { EditResult, ResourceEdit, RetryResult } from "@/lib/capture/edit";
import type { CaptureResult, ResourceCard as ResourceCardData } from "@/lib/capture/types";
import { LINK_ERRORS, parseCaptureInput } from "@/lib/capture/url";
import { cn } from "@/lib/utils";

import { CaptureBar, type CaptureMessage } from "./capture-bar";
import {
  applyRefreshed,
  captureSummary,
  draftCard,
  mergeCaptured,
  withoutDrafts,
} from "./capture-state";
import { EditResourceDialog } from "./edit-resource-dialog";
import { CaptureCard, type CardView } from "./capture-card";
import { fetchResourceCards, usePendingRefresh } from "./use-pending-refresh";
import { useQuickSave } from "./use-quick-save";

/** Server Actions (or test doubles) that act as the signed-in user. */
export type CaptureActions = {
  capture: (text: string) => Promise<CaptureResult>;
  retry: (id: string) => Promise<RetryResult>;
  update: (id: string, edit: ResourceEdit) => Promise<EditResult>;
};

/**
 * Capture bar plus the cards it produces. A save shows URL-only cards
 * straight away, confirms them with the server, then fills each one in as
 * its metadata arrives.
 */
export function CaptureWorkspace({
  initialCards,
  actions,
  loadCards = fetchResourceCards,
  className,
}: {
  initialCards: ResourceCardData[];
  actions: CaptureActions;
  loadCards?: (ids: string[]) => Promise<ResourceCardData[]>;
  className?: string;
}) {
  const [cards, setCards] = React.useState<CardView[]>(initialCards);
  const [value, setValue] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<CaptureMessage | null>(null);
  const [editing, setEditing] = React.useState<CardView | null>(null);
  const [editOpen, setEditOpen] = React.useState(false);
  const inputRef = React.useRef<HTMLTextAreaElement>(null);

  const parsed = React.useMemo(() => parseCaptureInput(value), [value]);
  const linkCount = parsed.items.filter((item) => item.ok).length;

  const pendingIds = cards
    .filter((card) => !card.draft && card.metadataStatus === "pending")
    .map((card) => card.id);

  usePendingRefresh({
    ids: pendingIds,
    load: loadCards,
    onCards: (fresh) => setCards((previous) => applyRefreshed(previous, fresh)),
  });

  async function save(text: string, fromClipboard = false) {
    const input = parseCaptureInput(text);
    const links = input.items.flatMap((item) => (item.ok ? [item.link] : []));
    if (input.tooMany) {
      setMessage({ tone: "error", text: LINK_ERRORS.tooMany });
      return;
    }
    if (links.length === 0) {
      const firstError = input.items.find((item) => !item.ok);
      setMessage({
        tone: "error",
        text: fromClipboard
          ? "Your clipboard doesn't have a link in it."
          : firstError && !firstError.ok
            ? firstError.error
            : LINK_ERRORS.empty,
      });
      return;
    }

    const known = new Set(cards.map((card) => card.normalizedUrl));
    const drafts = links
      .filter((link) => !known.has(link.normalizedUrl))
      .map((link) => draftCard(link));
    const draftUrls = new Set(drafts.map((draft) => draft.normalizedUrl));
    setCards((previous) => [...drafts, ...previous]);
    if (!fromClipboard) setValue("");
    setMessage(null);
    setBusy(true);

    let result: CaptureResult;
    try {
      result = await actions.capture(text);
    } catch {
      result = {
        ok: false,
        code: "failed",
        error: "Couldn't save right now. Try again in a moment.",
        rejected: [],
      };
    }
    setBusy(false);

    if (!result.ok) {
      setCards((previous) => withoutDrafts(previous, draftUrls));
      if (!fromClipboard) setValue((current) => current || text);
      setMessage({ tone: "error", text: result.error });
      return;
    }

    const confirmed = result;
    setCards((previous) =>
      mergeCaptured(withoutDrafts(previous, draftUrls), confirmed.items, Date.now()),
    );
    setMessage({ tone: "success", text: captureSummary(confirmed) });
  }

  useQuickSave({
    enabled: !busy,
    onText: (text) => void save(text, true),
    onUnavailable: () => {
      inputRef.current?.focus();
      setMessage({
        tone: "neutral",
        text: "Paste your link here, then press Enter. (Clipboard access is off for this site.)",
      });
    },
  });

  async function retry(card: CardView) {
    setCards((previous) => previous.map((c) => (c.id === card.id ? { ...c, retrying: true } : c)));
    const result = await actions
      .retry(card.id)
      .catch((): RetryResult => ({ ok: false, error: "Couldn't refresh this link. Try again." }));
    setCards((previous) =>
      previous.map((c) =>
        c.id === card.id
          ? { ...c, retrying: false, metadataStatus: result.ok ? "pending" : c.metadataStatus }
          : c,
      ),
    );
    if (!result.ok) setMessage({ tone: "error", text: result.error });
  }

  async function update(id: string, edit: ResourceEdit): Promise<EditResult> {
    const result = await actions
      .update(id, edit)
      .catch((): EditResult => ({ ok: false, error: "Couldn't save your changes. Try again." }));
    if (result.ok) {
      setCards((previous) =>
        previous.map((card) => (card.id === id ? { ...card, ...result.card } : card)),
      );
    }
    return result;
  }

  return (
    <div className={cn("flex flex-col gap-8", className)}>
      <CaptureBar
        className="max-w-2xl"
        value={value}
        onValueChange={(next) => {
          setValue(next);
          if (message?.tone !== "neutral") setMessage(null);
        }}
        onSubmit={() => void save(value)}
        linkCount={linkCount}
        busy={busy}
        message={message}
        inputRef={inputRef}
      />

      {cards.length > 0 ? (
        <section aria-labelledby="recent-saves-title">
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <h2 id="recent-saves-title" className="text-base font-semibold tracking-[-0.015em]">
              Recently saved
            </h2>
            <Link
              href="/library"
              className="text-sm text-muted-foreground underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:text-foreground hover:decoration-border-strong"
            >
              View library
            </Link>
          </div>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {cards.map((card) => (
                <motion.li
                  key={card.normalizedUrl}
                  layout="position"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  className="flex"
                >
                  <CaptureCard
                    card={card}
                    onEdit={(target) => {
                      setEditing(target);
                      setEditOpen(true);
                    }}
                    onRetry={(target) => void retry(target)}
                    className="w-full"
                  />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
      ) : null}

      <EditResourceDialog
        card={editing}
        open={editOpen}
        onOpenChange={setEditOpen}
        onSave={update}
      />
    </div>
  );
}
