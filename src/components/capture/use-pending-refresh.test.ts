import { afterEach, describe, expect, it, vi } from "vitest";

import type { ResourceCard } from "@/lib/capture/types";

import { fetchResourceCards } from "./use-pending-refresh";

function idsFrom(url: string): string[] {
  return decodeURIComponent(new URL(url, "http://stash.test").searchParams.get("ids") ?? "").split(
    ",",
  );
}

function cardsResponse(ids: string[]) {
  const cards = ids.map((id) => ({ id }) as unknown as ResourceCard);
  return new Response(JSON.stringify({ cards }), { status: 200 });
}

describe("fetchResourceCards", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks for at most 50 ids per request and merges the results", async () => {
    const fetchMock = vi.fn(async (url: string) => cardsResponse(idsFrom(url)));
    vi.stubGlobal("fetch", fetchMock);
    const ids = Array.from({ length: 120 }, (_, i) => `id-${i}`);

    const cards = await fetchResourceCards(ids);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.map(([url]) => idsFrom(url).length)).toEqual([50, 50, 20]);
    expect(cards.map((card) => card.id)).toEqual(ids);
  });

  it("keeps the cards it could load when one batch fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        idsFrom(url)[0] === "id-50"
          ? new Response("{}", { status: 500 })
          : cardsResponse(idsFrom(url)),
      ),
    );
    const cards = await fetchResourceCards(Array.from({ length: 60 }, (_, i) => `id-${i}`));
    expect(cards).toHaveLength(50);
  });

  it("fails when nothing could be loaded", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 401 })),
    );
    await expect(fetchResourceCards(["id-1"])).rejects.toThrow("Could not refresh links (401).");
  });
});
