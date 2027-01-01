import { describe, expect, it } from "vitest";

import type { ResourceCard } from "@/lib/capture/types";
import { parseLink } from "@/lib/capture/url";

import {
  applyRefreshed,
  captureSummary,
  draftCard,
  mergeCaptured,
  withoutDrafts,
} from "./capture-state";

function card(id: string, url: string, over: Partial<ResourceCard> = {}): ResourceCard {
  return {
    id,
    url,
    normalizedUrl: url,
    domain: new URL(url).hostname,
    title: null,
    description: null,
    siteName: null,
    thumbnailUrl: null,
    faviconUrl: null,
    author: null,
    publishedAt: null,
    contentType: "other",
    estimatedMinutes: null,
    metadataStatus: "pending",
    createdAt: "2026-12-04T00:00:00.000Z",
    ...over,
  };
}

function link(raw: string) {
  const parsed = parseLink(raw);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.link;
}

describe("draftCard", () => {
  it("is a URL-only pending card with a type guessed from the URL", () => {
    const draft = draftCard(link("https://github.com/supabase/supabase"));
    expect(draft).toMatchObject({
      id: "draft:https://github.com/supabase/supabase",
      draft: true,
      title: null,
      metadataStatus: "pending",
      contentType: "repository",
      domain: "github.com",
    });
    expect(draftCard(link("https://example.com/x")).contentType).toBe("other");
  });
});

describe("mergeCaptured", () => {
  it("replaces drafts with confirmed cards in paste order and flashes existing ones", () => {
    const old = card("old", "https://example.com/old", { metadataStatus: "ready", title: "Old" });
    const kept = card("kept", "https://example.com/kept", { metadataStatus: "ready" });
    const draft = draftCard(link("https://example.com/new"));
    const merged = mergeCaptured(
      [draft, old, kept],
      [
        { ...card("new", "https://example.com/new"), isNew: true },
        { ...old, isNew: false },
      ],
      42,
    );

    expect(merged.map((c) => c.id)).toEqual(["new", "old", "kept"]);
    expect(merged[0]).not.toHaveProperty("draft");
    expect(merged[0]?.flashKey).toBeUndefined();
    expect(merged[1]?.flashKey).toBe(42);
    expect(merged[1]).not.toHaveProperty("isNew");
  });

  it("drops failed drafts only", () => {
    const draft = draftCard(link("https://example.com/new"));
    const saved = card("saved", "https://example.com/saved");
    expect(withoutDrafts([draft, saved], new Set([draft.normalizedUrl]))).toEqual([saved]);
  });
});

describe("applyRefreshed", () => {
  it("updates matching cards in place and clears the retrying flag", () => {
    const a = { ...card("a", "https://example.com/a"), retrying: true };
    const b = card("b", "https://example.com/b");
    const next = applyRefreshed([a, b], [{ ...a, title: "A", metadataStatus: "ready" }]);
    expect(next[0]).toMatchObject({
      id: "a",
      title: "A",
      metadataStatus: "ready",
      retrying: false,
    });
    expect(next[1]).toBe(b);
  });

  it("returns the same list when nothing came back", () => {
    const list = [card("a", "https://example.com/a")];
    expect(applyRefreshed(list, [])).toBe(list);
  });
});

describe("captureSummary", () => {
  const item = (id: string, isNew: boolean) => ({
    ...card(id, `https://example.com/${id}`),
    isNew,
  });

  it("describes new, existing and skipped links", () => {
    expect(captureSummary({ ok: true, items: [item("a", true)], rejected: [] })).toBe(
      "Saved. Fetching the details now.",
    );
    expect(
      captureSummary({
        ok: true,
        items: [item("a", true), item("b", true), item("c", false)],
        rejected: [{ input: "nope", error: "x" }],
      }),
    ).toBe("Saved 2 links. 1 was already in your stash. Skipped 1 line that isn't a link.");
    expect(captureSummary({ ok: true, items: [item("a", false)], rejected: [] })).toBe(
      "Already in your stash.",
    );
    expect(
      captureSummary({ ok: true, items: [item("a", false), item("b", false)], rejected: [] }),
    ).toBe("All 2 were already in your stash.");
  });
});
