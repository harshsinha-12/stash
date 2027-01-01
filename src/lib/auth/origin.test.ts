import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { callbackUrl, getRequestOrigin } from "./origin";

vi.mock("server-only", () => ({}));

const requestHeaders = vi.hoisted(() => ({ current: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => requestHeaders.current }));

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
  requestHeaders.current = new Headers({
    origin: "https://evil.example",
    "x-forwarded-host": "evil.example",
    host: "stash.test",
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("getRequestOrigin", () => {
  it("uses NEXT_PUBLIC_SITE_URL over any request header when set", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://stash.example/");
    expect(await getRequestOrigin()).toBe("https://stash.example");
    expect(await callbackUrl("/library", "recovery")).toBe(
      "https://stash.example/auth/callback?next=%2Flibrary&flow=recovery",
    );
  });

  it("falls back to the request origin, then the forwarded host", async () => {
    requestHeaders.current = new Headers({ origin: "http://127.0.0.1:3100", host: "x" });
    expect(await getRequestOrigin()).toBe("http://127.0.0.1:3100");

    requestHeaders.current = new Headers({ "x-forwarded-host": "stash.test", host: "internal" });
    expect(await getRequestOrigin()).toBe("https://stash.test");

    requestHeaders.current = new Headers({ host: "localhost:3000" });
    expect(await getRequestOrigin()).toBe("http://localhost:3000");
  });

  it("refuses to trust request headers in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await expect(getRequestOrigin()).rejects.toThrow(/^NEXT_PUBLIC_SITE_URL is not set/);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://stash.example");
    expect(await getRequestOrigin()).toBe("https://stash.example");
  });

  it("never puts an unsafe destination in the callback URL", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://stash.example");
    expect(await callbackUrl("/.//evil.example", "signup")).toBe(
      "https://stash.example/auth/callback?next=%2Fdashboard&flow=signup",
    );
  });
});
