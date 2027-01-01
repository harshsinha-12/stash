import { describe, expect, it } from "vitest";

import { brandSiteName, knownSiteName, stripSiteFromTitle, tidyDescription } from "./tidy";

describe("stripSiteFromTitle", () => {
  const strip = (title: string, host: string, siteName: string | null = null) =>
    stripSiteFromTitle(title, { siteNames: [siteName], host });

  it.each([
    // [title, host, og:site_name, expected]
    [
      "GitHub - supabase/supabase: The Postgres development platform.",
      "github.com",
      "GitHub",
      "supabase/supabase: The Postgres development platform.",
    ],
    ["React v19 – React", "react.dev", null, "React v19"],
    [
      "Designing calm software — Field Notes",
      "fieldnotes.example",
      "Field Notes",
      "Designing calm software",
    ],
    ["Pricing | Supabase", "supabase.com", null, "Pricing"],
    ["Release notes · Linear", "linear.app", "Linear", "Release notes"],
    ["YouTube: How bread rises", "www.youtube.com", "YouTube", "How bread rises"],
    ["Election results - BBC News", "www.bbc.co.uk", "BBC News", "Election results"],
  ])("removes the site name from %j", (title, host, siteName, expected) => {
    expect(strip(title, host, siteName)).toBe(expected);
  });

  it("removes a short form of the site name", () => {
    expect(
      strip("overflow-wrap CSS property - CSS | MDN", "developer.mozilla.org", "MDN Web Docs"),
    ).toBe("overflow-wrap CSS property - CSS");
  });

  it("removes a prefix and a suffix together", () => {
    expect(strip("GitHub - octocat/hello: A first repo · GitHub", "github.com", "GitHub")).toBe(
      "octocat/hello: A first repo",
    );
  });

  it.each([
    ["Rust and Go, compared - a field guide", "example.com", null],
    ["supabase/supabase: The Postgres development platform", "github.com", "GitHub"],
    ["Read-only replicas", "supabase.com", "Supabase"],
    ["Supabase (@supabase) on X", "x.com", "X"],
    ["Field Notes", "fieldnotes.example", "Field Notes"],
  ])("leaves %j alone", (title, host, siteName) => {
    expect(strip(title, host, siteName)).toBe(title);
  });

  it("never leaves a title empty", () => {
    expect(strip("React | React", "react.dev")).toBe("React");
    expect(strip("GitHub - ", "github.com", "GitHub")).toBe("GitHub -");
  });
});

describe("tidyDescription", () => {
  it("drops shortened links and the emoji around them", () => {
    expect(
      tidyDescription("The Postgres development platform. 🌐 https://t.co/kHsst88XA1 ⭐ ..."),
    ).toBe("The Postgres development platform.");
  });

  it.each([
    ["Read the thread: https://lnkd.in/eQ3xYz 👇", "Read the thread"],
    ["New essay → bit.ly/3calm", "New essay"],
    ["Slides https://buff.ly/abc and notes https://ow.ly/xyz inside", "Slides and notes inside"],
    ["Our launch https://example.com/post?utm_source=x&utm_medium=y is live", "Our launch is live"],
    ["Great read ⭐ ...", "Great read"],
    ["Three ideas worth keeping   …", "Three ideas worth keeping"],
  ])("tidies %j", (input, expected) => {
    expect(tidyDescription(input)).toBe(expected);
  });

  it.each([
    "Docs at https://supabase.com/docs for every client.",
    "Ship calmly 🚀 and sleep well.",
    "rabbit.ly/burrow is a domain, not a shortener.",
    "Ends mid-thought...",
  ])("leaves %j alone", (input) => {
    expect(tidyDescription(input)).toBe(input);
  });

  it("returns null when only links and symbols are left", () => {
    expect(tidyDescription("https://t.co/abc123 🔗")).toBeNull();
  });
});

describe("brandSiteName", () => {
  it.each([
    ["X (formerly Twitter)", "x.com", "X"],
    ["Twitter", "twitter.com", "X"],
    ["arXiv.org", "arxiv.org", "arXiv"],
    ["GitHub", "github.com", "GitHub"],
    ["Nielsen Norman Group", "www.nngroup.com", "Nielsen Norman Group"],
    ["Lenny's Newsletter", "lenny.substack.com", "Lenny's Newsletter"],
    ["Acme (formerly Widgets Inc)", "acme.example", "Acme"],
  ])("%j on %s → %j", (siteName, host, expected) => {
    expect(brandSiteName(siteName, host)).toBe(expected);
  });

  it("falls back to the platform's name, then to nothing (the card shows the domain)", () => {
    expect(brandSiteName(null, "www.youtube.com")).toBe("YouTube");
    expect(brandSiteName(null, "example.com")).toBeNull();
  });

  it("knows platforms by subdomain", () => {
    expect(knownSiteName("gist.github.com")).toBe("GitHub");
    expect(knownSiteName("example.com")).toBeNull();
  });
});
