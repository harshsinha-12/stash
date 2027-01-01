import { describe, expect, it } from "vitest";

import { loginPathFor, routeAccess, safeNextPath, withNext } from "./routes";

describe("routeAccess", () => {
  it.each([
    ["/login", "guest"],
    ["/signup/", "guest"],
    ["/forgot-password", "guest"],
    ["/reset-password", "public"],
    ["/auth/callback", "public"],
    ["/u/alice", "public"],
    ["/share/abc123", "public"],
    ["/api/jobs/enrichment", "public"],
    ["/api/jobsearch", "protected"],
    ["/api/resources", "protected"],
    ["/", "protected"],
    ["/dashboard", "protected"],
    ["/onboarding", "protected"],
    ["/settings", "protected"],
    ["/user", "protected"],
    ["/authors", "protected"],
    ["/shared", "protected"],
  ])("%s is %s", (path, access) => {
    expect(routeAccess(path)).toBe(access);
  });
});

describe("safeNextPath", () => {
  it.each([
    ["/library", "/library"],
    ["/library?view=grid#top", "/library?view=grid#top"],
    ["/u/alice", "/u/alice"],
    ["/reset-password", "/reset-password"],
  ])("keeps the same-site path %s", (raw, expected) => {
    expect(safeNextPath(raw)).toBe(expected);
  });

  it.each([
    [null],
    [""],
    ["library"],
    ["https://evil.example/phish"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["/.//evil.example"],
    ["/..//evil.example"],
    ["/%2e//evil.example"],
    ["/%2E%2E//evil.example/path?x=1"],
    ["/././/evil.example"],
    ["/a/..//evil.example"],
    ["/%2f%2fevil.example"],
    ["/%2F%2Fevil.example"],
    ["/%5c%5cevil.example"],
    ["/%5Cevil.example"],
    ["/.%2f/evil.example"],
    ["/%2E/%2F/evil.example"],
    ["/\nlibrary"],
    ["/login"],
    ["/signup?next=/x"],
    ["/auth/callback?code=1"],
    ["/auth"],
    [`/${"a".repeat(2050)}`],
  ])("falls back to the dashboard for %j", (raw) => {
    expect(safeNextPath(raw)).toBe("/dashboard");
  });

  it("keeps percent-encoding as is, so encoded line breaks cannot split headers", () => {
    expect(safeNextPath("/%0d%0aSet-Cookie:x")).toBe("/%0d%0aSet-Cookie:x");
  });

  it("uses a custom fallback", () => {
    expect(safeNextPath("//evil.example", "/onboarding")).toBe("/onboarding");
  });
});

describe("loginPathFor and withNext", () => {
  it("carries the destination unless it is the dashboard", () => {
    expect(loginPathFor("/library", "?view=grid")).toBe("/login?next=%2Flibrary%3Fview%3Dgrid");
    expect(loginPathFor("/dashboard")).toBe("/login");
    expect(loginPathFor("/")).toBe("/login?next=%2F");
  });

  it("appends a safe next to auth links", () => {
    expect(withNext("/signup", "/settings")).toBe("/signup?next=%2Fsettings");
    expect(withNext("/login?error=x", "/settings")).toBe("/login?error=x&next=%2Fsettings");
    expect(withNext("/signup", "https://evil.example")).toBe("/signup");
    expect(withNext("/signup", null)).toBe("/signup");
  });
});
