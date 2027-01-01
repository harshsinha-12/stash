import { describe, expect, it } from "vitest";

import { displayTitle, durationLabel, formatMinutes, linkLabel, sourceLabel } from "./display";

describe("linkLabel", () => {
  it("drops the scheme, www and trailing slash", () => {
    expect(linkLabel("https://www.example.com/blog/post/")).toBe("example.com/blog/post");
    expect(linkLabel("https://example.com/")).toBe("example.com");
  });

  it("keeps a non-default port and decodes the path", () => {
    expect(linkLabel("http://fixtures.test:8080/caf%C3%A9")).toBe("fixtures.test:8080/café");
  });

  it("survives invalid percent-encoding", () => {
    expect(linkLabel("https://example.com/%E0%A4%A")).toBe("example.com/%E0%A4%A");
  });

  it("truncates long links", () => {
    const label = linkLabel(`https://example.com/${"a".repeat(200)}`, 30);
    expect(label).toHaveLength(30);
    expect(label.endsWith("…")).toBe(true);
  });
});

describe("card labels", () => {
  it("falls back to the link when there is no title", () => {
    expect(displayTitle({ title: null, url: "https://example.com/a" })).toBe("example.com/a");
    expect(displayTitle({ title: "Hello", url: "https://example.com/a" })).toBe("Hello");
  });

  it("prefers the site name over the domain", () => {
    expect(sourceLabel({ siteName: "Field Notes", domain: "fieldnotes.blog" })).toBe("Field Notes");
    expect(sourceLabel({ siteName: null, domain: "fieldnotes.blog" })).toBe("fieldnotes.blog");
  });
});

describe("durationLabel", () => {
  it("speaks the content type's verb", () => {
    expect(durationLabel({ estimatedMinutes: 8, contentType: "article" })).toBe("8 min read");
    expect(durationLabel({ estimatedMinutes: 12, contentType: "video" })).toBe("12 min watch");
    expect(durationLabel({ estimatedMinutes: 45, contentType: "podcast" })).toBe("45 min listen");
    expect(durationLabel({ estimatedMinutes: 180, contentType: "course" })).toBe("3 h");
  });

  it("is empty without a duration", () => {
    expect(durationLabel({ estimatedMinutes: null, contentType: "article" })).toBeNull();
    expect(durationLabel({ estimatedMinutes: 0, contentType: "article" })).toBeNull();
  });

  it("formats hours", () => {
    expect(formatMinutes(59)).toBe("59 min");
    expect(formatMinutes(80)).toBe("1 h 20 min");
  });
});
