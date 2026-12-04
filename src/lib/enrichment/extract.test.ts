// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { classifyUrl } from "./classify";
import { decodeHtml } from "./decode";
import { extractFromHtml, extractFromUrl, extractWithoutBody } from "./extract";
import { cleanDate, cleanText, cleanUrl, durationToMinutes } from "./sanitize";

const NOW = Date.parse("2026-12-03T12:00:00Z");

function words(count: number): string {
  return Array.from({ length: count }, (_, i) => `word${i % 50}`).join(" ");
}

function fixture(name: string, body = words(920)): string {
  return readFileSync(join(__dirname, "__fixtures__", name), "utf8").replace("ARTICLE_BODY", body);
}

function extract(
  name: string,
  requestedUrl: string,
  extra: { finalUrl?: string; status?: number } = {},
) {
  return extractFromHtml({
    html: fixture(name),
    requestedUrl,
    finalUrl: extra.finalUrl ?? requestedUrl,
    status: extra.status ?? 200,
    now: NOW,
  });
}

describe("extractFromHtml", () => {
  it("uses Open Graph first when it is complete", () => {
    const result = extract("rich-og.html", "https://fieldnotes.example/calm-software");
    expect(result.status).toBe("ready");
    expect(result.blocked).toBe(false);
    expect(result.fields).toEqual({
      title: "Designing calm software",
      description: "Why the best tools get out of your way, and how to build them.",
      site_name: "Field Notes",
      thumbnail_url: "https://cdn.fieldnotes.example/covers/calm.png",
      favicon_url: "https://fieldnotes.example/favicon-32.png",
      author: "Ada Park",
      published_at: "2026-10-02T08:30:00.000Z",
      content_type: "article",
      estimated_minutes: 4,
    });
    expect(result.provenance).toEqual({
      title: "og",
      description: "og",
      site_name: "og",
      thumbnail_url: "og",
      favicon_url: "html",
      author: "og",
      published_at: "og",
      content_type: "json_ld",
      estimated_minutes: "html",
    });
  });

  it("falls back to HTML metadata when there is no Open Graph", () => {
    const result = extract("missing-og.html", "https://notes.example/consensus");
    expect(result.status).toBe("ready");
    expect(result.fields).toMatchObject({
      title: "Notes on consensus protocols",
      description: "A plain page with no Open Graph tags at all.",
      author: "Lin Okafor",
      favicon_url: "https://notes.example/static/icon.ico",
      content_type: "article",
      estimated_minutes: 4,
    });
    expect(result.fields.thumbnail_url).toBeUndefined();
    expect(result.provenance).toMatchObject({ title: "html", description: "html", author: "html" });
  });

  it("uses Twitter Cards when they are all there is", () => {
    const result = extract("twitter-only.html", "https://essays.example.org/cadence");
    expect(result.fields).toMatchObject({
      title: "Ship small, ship often",
      description: "A short essay on release cadence.",
      thumbnail_url: "https://images.example.org/cadence.jpg",
      favicon_url: "https://essays.example.org/favicon.ico",
    });
    expect(result.provenance).toMatchObject({
      title: "twitter_card",
      description: "twitter_card",
      thumbnail_url: "twitter_card",
      favicon_url: "url",
    });
  });

  it("reads JSON-LD graphs when it is the only metadata", () => {
    const result = extract("jsonld-only.html", "https://dailybyte.example/2026/pg19-ivm");
    expect(result.status).toBe("ready");
    expect(result.fields).toMatchObject({
      title: "Postgres 19 ships incremental view maintenance",
      description: "What changes for teams running materialized views.",
      thumbnail_url: "https://dailybyte.example/img/pg19.webp",
      author: "Rae Moreno, Sam Ito",
      published_at: "2026-11-20T00:00:00.000Z",
      site_name: "The Daily Byte",
      content_type: "article",
    });
    expect(result.provenance).toMatchObject({
      title: "json_ld",
      thumbnail_url: "json_ld",
      author: "json_ld",
      published_at: "json_ld",
      site_name: "json_ld",
      content_type: "json_ld",
    });
  });

  it("keeps public LinkedIn post metadata", () => {
    const result = extract(
      "linkedin-public-post.html",
      "https://www.linkedin.com/posts/priya-raman_evaluation-activity-7200000000000000000-abcd",
    );
    expect(result.blocked).toBe(false);
    expect(result.status).toBe("ready");
    expect(result.fields).toMatchObject({
      title: "Priya Raman on LinkedIn: We just open-sourced our evaluation harness",
      thumbnail_url: "https://media.licdn.example/dms/image/post-cover.jpg",
      site_name: "LinkedIn",
      content_type: "social_post",
    });
    expect(result.provenance.site_name).toBe("url");
  });

  it("classifies public LinkedIn articles as social articles", () => {
    const result = extract(
      "linkedin-pulse.html",
      "https://www.linkedin.com/pulse/hiring-your-first-designer-marco-silva",
    );
    expect(result.fields).toMatchObject({
      title: "Hiring your first designer",
      author: "Marco Silva",
      content_type: "social_article",
    });
  });

  it("leaves fields blank on the LinkedIn auth wall instead of storing sign-in text", () => {
    const result = extract(
      "linkedin-authwall.html",
      "https://www.linkedin.com/posts/someone_private-activity-7100000000000000000-wxyz",
      { finalUrl: "https://www.linkedin.com/authwall?trk=gf&sessionRedirect=x" },
    );
    expect(result.blocked).toBe(true);
    expect(result.status).toBe("partial");
    expect(result.fields.title).toBeUndefined();
    expect(result.fields.description).toBeUndefined();
    expect(result.fields.thumbnail_url).toBeUndefined();
    expect(result.fields).toMatchObject({ site_name: "LinkedIn", content_type: "social_post" });
  });

  it("detects the LinkedIn sign-in page even without a redirect", () => {
    const result = extract(
      "linkedin-authwall.html",
      "https://www.linkedin.com/feed/update/urn:li:activity:7100000000000000000",
    );
    expect(result.blocked).toBe(true);
    expect(result.fields.title).toBeUndefined();
  });

  it("treats LinkedIn's 999 response as blocked", () => {
    const result = extract(
      "linkedin-public-post.html",
      "https://www.linkedin.com/posts/x-activity-1",
      { status: 999 },
    );
    expect(result.blocked).toBe(true);
    expect(result.fields.title).toBeUndefined();
  });

  it("keeps public X post metadata", () => {
    const result = extract(
      "x-public-post.html",
      "https://x.com/gracehopper/status/1234567890123456789",
    );
    expect(result.blocked).toBe(false);
    expect(result.fields).toMatchObject({
      title: 'Grace Hopper on X: "The most dangerous phrase is: we\'ve always done it this way."',
      description: "The most dangerous phrase is: we've always done it this way.",
      thumbnail_url: "https://pbs.twimg.example/media/quote.jpg",
      site_name: "X",
      content_type: "social_post",
    });
    expect(result.originals).toEqual({ site_name: "X (formerly Twitter)" });
  });

  it("leaves fields blank on X's generic logged-out shell", () => {
    const result = extract("x-login-wall.html", "https://x.com/someone/status/1999999999999999999");
    expect(result.blocked).toBe(true);
    expect(result.status).toBe("partial");
    expect(result.fields.title).toBeUndefined();
    expect(result.fields.description).toBeUndefined();
    expect(result.fields.thumbnail_url).toBeUndefined();
    expect(result.fields).toMatchObject({ content_type: "social_post", site_name: "X" });
  });

  it("treats bot checks as blocked", () => {
    const result = extract("cloudflare-challenge.html", "https://news.example.com/story", {
      status: 403,
    });
    expect(result.blocked).toBe(true);
    expect(result.fields.title).toBeUndefined();
  });

  it("recognizes papers from citation metadata", () => {
    const result = extract("paper-citation.html", "https://papers.example.edu/abs/1706.03762");
    expect(result.fields).toMatchObject({
      title: "Attention Is All You Need",
      author: "Vaswani, Ashish, Shazeer, Noam, Parmar, Niki et al.",
      published_at: "2017-06-12T00:00:00.000Z",
      content_type: "paper",
      site_name: "arXiv.org",
    });
    expect(result.provenance).toMatchObject({ title: "html", content_type: "html" });
    expect(result.fields.description).toMatch(/^The dominant sequence transduction models/);
  });

  it("estimates video length from JSON-LD duration", () => {
    const result = extract("youtube-video.html", "https://www.youtube.com/watch?v=abc123");
    expect(result.fields).toMatchObject({
      title: "How databases store data on disk",
      content_type: "video",
      estimated_minutes: 13,
      published_at: "2026-08-01T17:00:00.000Z",
    });
    expect(result.provenance).toMatchObject({ content_type: "url", estimated_minutes: "json_ld" });
  });

  it("survives malformed HTML and refuses unsafe image URLs", () => {
    const result = extract("malformed.html", "https://broken.example/page");
    expect(result.fields.title).toBe("Broken but & readable title");
    expect(result.fields.description).toBe("Still a fine description");
    expect(result.fields.thumbnail_url).toBe("https://broken.example/images/fallback-cover.png");
    expect(result.provenance.thumbnail_url).toBe("html");
    expect(result.fields.published_at).toBeUndefined();
    expect(JSON.stringify(result.fields)).not.toMatch(/javascript:|data:|192\.168|injected|alert/);
  });

  it("strips direction overrides, zero-width and control characters, and honors <base>", () => {
    const result = extract("hostile-text.html", "https://hostile.example/doc");
    expect(result.fields.title).toBe("Invoicefdp.exe ready");
    expect(result.fields.description).toBe("Line one line two tabbed");
    expect(result.fields.site_name).toBeUndefined();
    expect(result.fields.thumbnail_url).toBe("https://cdn.relative.example/assets/cover.png");
  });

  it("tidies titles and descriptions and keeps the page's wording", () => {
    const result = extractFromHtml({
      html: `<html><head>
        <title>supabase/supabase</title>
        <meta property="og:site_name" content="GitHub">
        <meta property="og:title" content="GitHub - supabase/supabase: The Postgres development platform.">
        <meta property="og:description" content="The Postgres development platform. 🌐 https://t.co/kHsst88XA1 ⭐ https://bit.ly/3stars">
      </head><body><main>${words(300)}</main></body></html>`,
      requestedUrl: "https://github.com/supabase/supabase",
      finalUrl: "https://github.com/supabase/supabase",
      status: 200,
    });
    expect(result.fields).toMatchObject({
      title: "supabase/supabase: The Postgres development platform.",
      description: "The Postgres development platform.",
      site_name: "GitHub",
    });
    expect(result.provenance).toMatchObject({ title: "og", description: "og", site_name: "og" });
    expect(result.originals).toEqual({
      title: "GitHub - supabase/supabase: The Postgres development platform.",
      description:
        "The Postgres development platform. 🌐 https://t.co/kHsst88XA1 ⭐ https://bit.ly/3stars",
    });
  });

  it("skips a description that is only a short link", () => {
    const result = extractFromHtml({
      html: `<html><head>
        <meta property="og:title" content="Release notes">
        <meta property="og:description" content="🔗 https://lnkd.in/eQ3xYz">
        <meta name="description" content="What shipped this week.">
      </head><body><main>${words(300)}</main></body></html>`,
      requestedUrl: "https://notes.example/releases",
      finalUrl: "https://notes.example/releases",
      status: 200,
    });
    expect(result.fields.description).toBe("What shipped this week.");
    expect(result.provenance.description).toBe("html");
    expect(result.originals).toEqual({});
  });

  it("still recognises a sign-in title before tidying it", () => {
    const result = extractFromHtml({
      html: `<html><head><title>Sign in | Acme</title><meta property="og:site_name" content="Acme"></head>
        <body><form><input type="password"></form></body></html>`,
      requestedUrl: "https://acme.example/docs/private",
      finalUrl: "https://acme.example/login",
      status: 200,
    });
    expect(result.blocked).toBe(true);
    expect(result.fields.title).toBeUndefined();
  });

  it("does not add a reading time to short pages", () => {
    const result = extractFromHtml({
      html: fixture("missing-og.html", words(40)),
      requestedUrl: "https://notes.example/short",
      finalUrl: "https://notes.example/short",
      status: 200,
    });
    expect(result.fields.estimated_minutes).toBeUndefined();
  });
});

describe("extractWithoutBody", () => {
  it("marks PDFs as papers with no invented title", () => {
    const result = extractWithoutBody({
      requestedUrl: "https://research.example.edu/files/report-2026.pdf",
      finalUrl: "https://research.example.edu/files/report-2026.pdf",
      mime: "application/pdf",
    });
    expect(result.status).toBe("partial");
    expect(result.fields.title).toBeUndefined();
    expect(result.fields.content_type).toBe("paper");
  });

  it("uses direct image links as their own thumbnail", () => {
    const result = extractWithoutBody({
      requestedUrl: "https://images.example.com/moodboard.jpg",
      finalUrl: "https://images.example.com/moodboard.jpg",
      mime: "image/jpeg",
    });
    expect(result.fields).toMatchObject({
      content_type: "inspiration",
      thumbnail_url: "https://images.example.com/moodboard.jpg",
    });
  });
});

describe("extractFromUrl", () => {
  it("keeps a URL-only card with whatever the URL tells us", () => {
    expect(extractFromUrl("https://github.com/vercel/next.js").fields).toEqual({
      content_type: "repository",
      site_name: "GitHub",
    });
    expect(extractFromUrl("https://unknown.example/thing").fields).toEqual({});
  });
});

describe("classifyUrl", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "video"],
    ["https://youtu.be/dQw4w9WgXcQ", "video"],
    ["https://vimeo.com/123456", "video"],
    ["https://open.spotify.com/episode/abc", "podcast"],
    ["https://podcasts.apple.com/us/podcast/x/id1", "podcast"],
    ["https://arxiv.org/abs/1706.03762", "paper"],
    ["https://example.com/whitepaper.PDF", "paper"],
    ["https://doi.org/10.1145/3290605", "paper"],
    ["https://www.coursera.org/learn/machine-learning", "course"],
    ["https://www.udemy.com/course/rust/", "course"],
    ["https://github.com/vercel/next.js", "repository"],
    ["https://github.com/features/copilot", null],
    ["https://huggingface.co/meta-llama/Llama-3-8B", "repository"],
    ["https://huggingface.co/spaces/user/demo", "tool"],
    ["https://www.npmjs.com/package/cheerio", "repository"],
    ["https://x.com/user/status/123", "social_post"],
    ["https://twitter.com/user/status/123", "social_post"],
    ["https://x.com/i/article/123456", "social_article"],
    ["https://www.linkedin.com/posts/someone_activity-1", "social_post"],
    ["https://www.linkedin.com/pulse/some-article", "social_article"],
    ["https://www.linkedin.com/learning/react-basics", "course"],
    ["https://mastodon.social/@user/112233445566", "social_post"],
    ["https://www.reddit.com/r/rust/comments/abc/title/", "social_post"],
    ["https://dribbble.com/shots/123-thing", "inspiration"],
    ["https://www.producthunt.com/posts/thing", "tool"],
    ["https://apps.apple.com/us/app/things-3/id904237743", "tool"],
    ["https://someone.substack.com/p/an-essay", "article"],
    ["https://en.wikipedia.org/wiki/Consensus_(computer_science)", "article"],
    ["https://example.com/", null],
  ])("%s -> %s", (url, type) => {
    expect(classifyUrl(new URL(url))).toBe(type);
  });
});

describe("sanitize helpers", () => {
  it("cleans text", () => {
    expect(cleanText("  a\n\tb  ", 100)).toBe("a b");
    expect(cleanText("<em>Hi</em> there", 100)).toBe("Hi there");
    expect(cleanText("   ", 100)).toBeNull();
    expect(cleanText("— | —", 100)).toBeNull();
    expect(cleanText(42, 100)).toBeNull();
    expect(cleanText("one two three four five six", 15)).toBe("one two three…");
  });

  it("only keeps public http(s) URLs", () => {
    expect(cleanUrl("/a.png", "https://site.example/x/")).toBe("https://site.example/a.png");
    expect(cleanUrl("//cdn.example.com/a.png", "https://site.example/")).toBe(
      "https://cdn.example.com/a.png",
    );
    expect(cleanUrl("javascript:alert(1)", "https://site.example/")).toBeNull();
    expect(cleanUrl("data:image/png;base64,AA", "https://site.example/")).toBeNull();
    expect(cleanUrl("http://127.0.0.1/a.png", "https://site.example/")).toBeNull();
    expect(cleanUrl("https://user:pw@cdn.example.com/a.png", "https://site.example/")).toBeNull();
    expect(cleanUrl("http://intranet.local/a.png", "https://site.example/")).toBeNull();
  });

  it("parses plausible dates only", () => {
    expect(cleanDate("2026-10-02T08:30:00Z", NOW)).toBe("2026-10-02T08:30:00.000Z");
    expect(cleanDate("2026", NOW)).toBeNull();
    expect(cleanDate("1850-01-01", NOW)).toBeNull();
    expect(cleanDate("2031-01-01", NOW)).toBeNull();
    expect(cleanDate("soon", NOW)).toBeNull();
  });

  it("parses durations", () => {
    expect(durationToMinutes("PT12M34S")).toBe(13);
    expect(durationToMinutes("PT1H")).toBe(60);
    expect(durationToMinutes("P1DT2H")).toBe(1560);
    expect(durationToMinutes("754")).toBe(13);
    expect(durationToMinutes("PT")).toBeNull();
    expect(durationToMinutes("later")).toBeNull();
  });

  it("decodes declared charsets", () => {
    const latin1 = Buffer.from('<meta charset="iso-8859-1"><title>Caf\xe9</title>', "latin1");
    expect(decodeHtml(latin1, null)).toContain("Café");
    expect(decodeHtml(Buffer.from("<title>Naïve</title>", "utf8"), "utf-8")).toContain("Naïve");
    expect(decodeHtml(Buffer.from([0xef, 0xbb, 0xbf, 0x68, 0x69]), "iso-8859-1")).toBe("hi");
  });
});
