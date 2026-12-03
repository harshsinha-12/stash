import { describe, expect, it } from "vitest";

import { filterNavItems } from "./command-menu";

describe("filterNavItems", () => {
  it("returns every page for an empty query", () => {
    expect(filterNavItems("  ")).toHaveLength(12);
  });

  it("matches labels and descriptions case-insensitively", () => {
    expect(filterNavItems("QUEUE").map((item) => item.href)).toEqual(["/queue"]);
    expect(filterNavItems("modules").map((item) => item.href)).toEqual(["/courses"]);
  });

  it("returns nothing when no page matches", () => {
    expect(filterNavItems("zzz")).toEqual([]);
  });
});

describe("filterNavItems ranking", () => {
  it("prefers a label match over a description match", () => {
    // "set" appears in Archive's description ("set-aside") and Settings' label.
    expect(filterNavItems("set")[0]?.href).toBe("/settings");
  });
});
