import { describe, expect, it } from "vitest";

import { MOBILE_TAB_HREFS, NAV_ITEMS, getNavItem, isActivePath } from "./navigation";

describe("navigation", () => {
  it("covers every core route from the product plan", () => {
    expect(NAV_ITEMS.map((item) => item.href)).toEqual([
      "/dashboard",
      "/library",
      "/favorites",
      "/queue",
      "/rediscover",
      "/courses",
      "/collections",
      "/reminders",
      "/analytics",
      "/archive",
      "/ask",
      "/settings",
    ]);
  });

  it("marks only Ask Stash as coming soon", () => {
    expect(NAV_ITEMS.filter((item) => item.comingSoon).map((item) => item.href)).toEqual(["/ask"]);
  });

  it("pins existing routes to the mobile tab bar", () => {
    for (const href of MOBILE_TAB_HREFS) expect(getNavItem(href).href).toBe(href);
  });

  it("matches a route and its children but not lookalike prefixes", () => {
    expect(isActivePath("/collections", "/collections")).toBe(true);
    expect(isActivePath("/collections/ai-llms", "/collections")).toBe(true);
    expect(isActivePath("/collections-old", "/collections")).toBe(false);
    expect(isActivePath(null, "/library")).toBe(false);
  });
});
