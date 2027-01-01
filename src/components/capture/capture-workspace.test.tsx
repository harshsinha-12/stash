import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { CaptureResult, ResourceCard } from "@/lib/capture/types";

import { CaptureWorkspace, type CaptureActions } from "./capture-workspace";

function card(id: string, url: string, over: Partial<ResourceCard> = {}): ResourceCard {
  return {
    id,
    url,
    normalizedUrl: url,
    domain: new URL(url).hostname.replace(/^www\./, ""),
    title: null,
    description: null,
    siteName: null,
    thumbnailUrl: null,
    faviconUrl: null,
    author: null,
    publishedAt: null,
    contentType: "other",
    estimatedMinutes: null,
    metadataStatus: "ready",
    createdAt: "2026-12-04T00:00:00.000Z",
    ...over,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function setup({
  initialCards = [],
  actions = {},
  loadCards = vi.fn(async (_ids: string[]) => [] as ResourceCard[]),
}: {
  initialCards?: ResourceCard[];
  actions?: Partial<CaptureActions>;
  loadCards?: (ids: string[]) => Promise<ResourceCard[]>;
} = {}) {
  const all: CaptureActions = {
    capture: vi.fn(async (): Promise<CaptureResult> => ({ ok: true, items: [], rejected: [] })),
    retry: vi.fn(async () => ({ ok: true as const, jobId: "job" })),
    update: vi.fn(async (id: string) => ({
      ok: true as const,
      card: card(id, "https://example.com/x"),
    })),
    ...actions,
  };
  const user = userEvent.setup();
  render(<CaptureWorkspace initialCards={initialCards} actions={all} loadCards={loadCards} />);
  const input = screen.getByRole("textbox", { name: "Link to save" });
  return { user, input, actions: all, loadCards };
}

const cardTitles = () =>
  screen
    .queryAllByRole("article")
    .map((article) => within(article).getByRole("heading").textContent);

afterEach(() => {
  vi.useRealTimers();
});

describe("CaptureWorkspace", () => {
  it("counts the links in a multi-line paste", async () => {
    const { user, input } = setup();
    await user.click(input);
    await user.paste("https://example.com/a\nnot a link\nexample.org/b");
    expect(screen.getByRole("button", { name: "Save 2" })).toBeInTheDocument();
  });

  it("shows URL-only cards straight away, then the confirmed ones", async () => {
    const pending = deferred<CaptureResult>();
    const { user, input, actions } = setup({
      actions: { capture: vi.fn(() => pending.promise) },
    });

    await user.click(input);
    await user.paste("https://github.com/supabase/supabase\nftp://nope.example/x");
    await user.keyboard("{Enter}");

    expect(actions.capture).toHaveBeenCalledWith(
      "https://github.com/supabase/supabase\nftp://nope.example/x",
    );
    expect(input).toHaveValue("");
    const draft = screen.getByRole("article");
    expect(draft).toHaveAttribute("data-status", "saving");
    expect(within(draft).getByText("Repository")).toBeInTheDocument();
    expect(cardTitles()).toEqual(["github.com/supabase/supabase, opens in a new tab"]);

    await act(async () =>
      pending.resolve({
        ok: true,
        items: [
          {
            ...card("r1", "https://github.com/supabase/supabase", {
              metadataStatus: "pending",
              contentType: "repository",
            }),
            isNew: true,
          },
        ],
        rejected: [
          { input: "ftp://nope.example/x", error: "Only http and https links can be saved." },
        ],
      }),
    );

    expect(screen.getByRole("article")).toHaveAttribute("data-status", "pending");
    expect(screen.getByText("Fetching details")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Saved. Fetching the details now. Skipped 1 line that isn't a link.",
    );
  });

  it("puts the text back and explains when saving fails", async () => {
    const { user, input } = setup({
      actions: {
        capture: vi.fn(async (): Promise<CaptureResult> => ({
          ok: false,
          code: "rate_limited",
          error: "You're saving links very quickly. Try again in a few minutes.",
          rejected: [],
        })),
      },
    });
    await user.type(input, "https://example.com/a{Enter}");

    expect(await screen.findByText(/saving links very quickly/)).toBeInTheDocument();
    expect(input).toHaveValue("https://example.com/a");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  it("explains an invalid link without calling the server", async () => {
    const { user, input, actions } = setup();
    await user.type(input, "ftp://files.example.com/a.pdf{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent("Only http and https links can be saved.");
    expect(actions.capture).not.toHaveBeenCalled();
  });

  it("moves a link that's already saved to the top instead of duplicating it", async () => {
    const first = card("a", "https://example.com/a", { title: "First" });
    const second = card("b", "https://example.com/b", { title: "Second" });
    const { user, input } = setup({
      initialCards: [first, second],
      actions: {
        capture: vi.fn(async (): Promise<CaptureResult> => ({
          ok: true,
          items: [{ ...second, isNew: false }],
          rejected: [],
        })),
      },
    });
    await user.type(input, "https://example.com/b{Enter}");

    await waitFor(() =>
      expect(cardTitles()).toEqual(["Second, opens in a new tab", "First, opens in a new tab"]),
    );
    expect(screen.getByRole("status")).toHaveTextContent("Already in your stash.");
  });

  it("retries a failed card and shows it as fetching again", async () => {
    const failed = card("f", "https://example.com/f", { metadataStatus: "failed" });
    const { user, actions } = setup({ initialCards: [failed] });

    expect(screen.getByText("No preview available")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Retry/ }));

    expect(actions.retry).toHaveBeenCalledWith("f");
    expect(await screen.findByText("Fetching details")).toBeInTheDocument();
  });

  it("offers to add details to a limited preview and saves the edit", async () => {
    const partial = card("p", "https://www.linkedin.com/posts/x-activity-1", {
      metadataStatus: "partial",
      siteName: "LinkedIn",
      contentType: "social_post",
    });
    const update = vi.fn(async () => ({
      ok: true as const,
      card: { ...partial, title: "A post about calm tools" },
    }));
    const { user } = setup({ initialCards: [partial], actions: { update } });

    expect(screen.getByText("Limited preview")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Add details/ }));
    const dialog = screen.getByRole("dialog", { name: "Edit details" });
    await user.type(within(dialog).getByLabelText("Title"), "A post about calm tools");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(update).toHaveBeenCalledWith("p", { title: "A post about calm tools" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(cardTitles()).toEqual(["A post about calm tools, opens in a new tab"]);
  });

  it("validates an edit before sending it", async () => {
    const { user, actions } = setup({ initialCards: [card("a", "https://example.com/a")] });
    await user.click(screen.getByRole("button", { name: /^Edit details for/ }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Image link"), "javascript:alert(1)");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    expect(within(dialog).getByText("Use a public http or https image link.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Image link")).toHaveAttribute("aria-invalid", "true");
    expect(actions.update).not.toHaveBeenCalled();
  });

  it("refreshes pending cards until their metadata arrives", async () => {
    const pendingCard = card("p", "https://example.com/p", { metadataStatus: "pending" });
    const loadCards = vi.fn(async (ids: string[]) => {
      expect(ids).toEqual(["p"]);
      return [{ ...pendingCard, title: "Now with a title", metadataStatus: "ready" as const }];
    });
    setup({ initialCards: [pendingCard], loadCards });

    expect(await screen.findByText("Now with a title", {}, { timeout: 4000 })).toBeInTheDocument();
    expect(loadCards).toHaveBeenCalledTimes(1);
  });
});

describe("Quick save (Cmd/Ctrl+Shift+V)", () => {
  // userEvent.setup() installs its own clipboard stub, so mock after setup().
  function mockClipboard(readText: () => Promise<string>) {
    Object.defineProperty(navigator, "clipboard", { value: { readText }, configurable: true });
  }

  function pressQuickSave(target: Element = document.body) {
    fireEvent.keyDown(target, { key: "V", code: "KeyV", metaKey: true, shiftKey: true });
  }

  it("saves the link on the clipboard", async () => {
    const { actions } = setup();
    mockClipboard(async () => "https://example.com/from-clipboard");

    pressQuickSave();
    await waitFor(() =>
      expect(actions.capture).toHaveBeenCalledWith("https://example.com/from-clipboard"),
    );
  });

  it("says so when the clipboard has no link", async () => {
    const { actions } = setup();
    mockClipboard(async () => "just some words");

    pressQuickSave();
    expect(
      await screen.findByText("Your clipboard doesn't have a link in it."),
    ).toBeInTheDocument();
    expect(actions.capture).not.toHaveBeenCalled();
  });

  it("falls back to the input when clipboard access is refused", async () => {
    const { input } = setup();
    mockClipboard(async () => {
      throw new DOMException("denied", "NotAllowedError");
    });

    pressQuickSave();
    await waitFor(() => expect(input).toHaveFocus());
    expect(screen.getByRole("status")).toHaveTextContent("Paste your link here, then press Enter.");
  });

  it("leaves the shortcut alone inside text fields", () => {
    const { input } = setup();
    const readText = vi.fn(async () => "https://example.com/x");
    mockClipboard(readText);

    pressQuickSave(input);
    expect(readText).not.toHaveBeenCalled();
  });
});
