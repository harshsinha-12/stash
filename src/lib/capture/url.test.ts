import { describe, expect, it } from "vitest";

import { isBlockedHostname, isPublicIPv4 } from "@/lib/net/addresses";

import { LINK_ERRORS, MAX_LINKS_PER_CAPTURE, parseCaptureInput, parseLink } from "./url";

function ok(input: string) {
  const result = parseLink(input);
  if (!result.ok) throw new Error(`expected ${input} to parse, got: ${result.error}`);
  return result.link;
}

describe("parseLink", () => {
  it.each([
    ["https://arxiv.org/abs/1706.03762", "arxiv.org"],
    ["http://example.com/path?utm=1#top", "example.com"],
    ["  https://www.linkedin.com/posts/someone  ", "linkedin.com"],
    ["https://my_blog.blogspot.com/2020/01/post.html", "my_blog.blogspot.com"],
    ["https://93.184.215.14/page", "93.184.215.14"],
  ])("accepts %s", (input, domain) => {
    expect(ok(input).domain).toBe(domain);
  });

  it("assumes https when the scheme is missing", () => {
    expect(ok("nextjs.org/docs").url).toBe("https://nextjs.org/docs");
    expect(ok("www.example.com").url).toBe("https://www.example.com/");
  });

  it("converts internationalized domains to punycode", () => {
    expect(ok("https://bücher.example.de/").domain).toBe("xn--bcher-kva.example.de");
  });

  it.each([
    ["", LINK_ERRORS.empty],
    ["   ", LINK_ERRORS.empty],
    ["javascript:alert(1)", LINK_ERRORS.scheme],
    ["data:text/html,<script>alert(1)</script>", LINK_ERRORS.scheme],
    ["ftp://files.example.com/a.pdf", LINK_ERRORS.scheme],
    ["file:///etc/passwd", LINK_ERRORS.scheme],
    ["https://user:secret@example.com", LINK_ERRORS.credentials],
    ["https://user@example.com", LINK_ERRORS.credentials],
    ["not a link", LINK_ERRORS.invalid],
    ["notalink", LINK_ERRORS.invalid],
    ["https://-bad-.example.com", LINK_ERRORS.invalid],
    ["http://localhost:3000", LINK_ERRORS.port],
    ["http://localhost", LINK_ERRORS.invalid],
    ["https://example.com:22/", LINK_ERRORS.port],
    ["https://example.com:6379/", LINK_ERRORS.port],
    ["http://127.0.0.1/", LINK_ERRORS.notPublic],
    ["http://2130706433/", LINK_ERRORS.notPublic], // 127.0.0.1 as a decimal integer
    ["http://0x7f.1/", LINK_ERRORS.notPublic], // 127.0.0.1 in hex shorthand
    ["http://10.0.0.8/admin", LINK_ERRORS.notPublic],
    ["http://169.254.169.254/latest/meta-data/", LINK_ERRORS.notPublic],
    ["http://100.100.100.200/", LINK_ERRORS.notPublic],
    ["http://[::1]/", LINK_ERRORS.notPublic],
    ["http://[::ffff:127.0.0.1]/", LINK_ERRORS.notPublic],
    ["https://printer.local/", LINK_ERRORS.notPublic],
    ["https://metadata.google.internal/computeMetadata/v1/", LINK_ERRORS.notPublic],
    ["https://router.home.arpa/", LINK_ERRORS.notPublic],
    ["https://app.localhost/", LINK_ERRORS.notPublic],
    [`https://example.com/${"a".repeat(2050)}`, LINK_ERRORS.tooLong],
  ])("rejects %j", (input, error) => {
    expect(parseLink(input)).toEqual({ ok: false, error });
  });

  it("allows common web ports", () => {
    expect(ok("https://example.com:8443/x").normalizedUrl).toBe("https://example.com:8443/x");
    expect(ok("http://example.com:80/x").normalizedUrl).toBe("http://example.com/x");
    expect(ok("https://example.com:443/x").url).toBe("https://example.com/x");
  });
});

describe("normalization", () => {
  it.each([
    ["HTTPS://Example.COM/Path/Case", "https://example.com/Path/Case"],
    ["https://example.com./a", "https://example.com/a"],
    ["https://example.com/a?utm_source=x&utm_medium=y", "https://example.com/a"],
    ["https://example.com/a?id=7&utm_campaign=z&fbclid=abc", "https://example.com/a?id=7"],
    ["https://example.com/a?UTM_Source=x&gclid=1&msclkid=2&page=2", "https://example.com/a?page=2"],
    ["https://example.com/a#section-2", "https://example.com/a"],
    ["https://example.com/#/docs/intro", "https://example.com/#/docs/intro"],
    ["https://example.com/#!/inbox", "https://example.com/#!/inbox"],
    ["https://example.com/a?", "https://example.com/a"],
    ["https://example.com/a/", "https://example.com/a/"],
    ["https://www.example.com/", "https://www.example.com/"],
    ["http://example.com/", "http://example.com/"],
  ])("%s -> %s", (input, normalized) => {
    expect(ok(input).normalizedUrl).toBe(normalized);
  });

  it("keeps meaningful parameters in their original order and encoding", () => {
    expect(
      ok("https://example.com/search?q=a%20b&sort=new&utm_source=x&page=2").normalizedUrl,
    ).toBe("https://example.com/search?q=a%20b&sort=new&page=2");
  });

  it("removes site-specific tracking parameters only on that site", () => {
    expect(ok("https://youtu.be/dQw4w9WgXcQ?si=abc&t=42").normalizedUrl).toBe(
      "https://youtu.be/dQw4w9WgXcQ?t=42",
    );
    expect(ok("https://www.youtube.com/watch?v=dQw4w9WgXcQ&feature=share&t=42").normalizedUrl).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42",
    );
    expect(ok("https://x.com/jack/status/20?s=20&t=AbC").normalizedUrl).toBe(
      "https://x.com/jack/status/20",
    );
    expect(
      ok("https://www.linkedin.com/posts/someone_activity-123?trk=public_post&utm_source=share")
        .normalizedUrl,
    ).toBe("https://www.linkedin.com/posts/someone_activity-123");
    expect(ok("https://example.com/video?t=42&s=3").normalizedUrl).toBe(
      "https://example.com/video?t=42&s=3",
    );
  });

  it("stores the link as pasted, minus nothing but parser normalization", () => {
    const link = ok("https://Example.com/a?utm_source=x#notes");
    expect(link.url).toBe("https://example.com/a?utm_source=x#notes");
    expect(link.normalizedUrl).toBe("https://example.com/a");
  });
});

describe("parseCaptureInput", () => {
  it("splits newline and space separated links and dedupes by normalized URL", () => {
    const { items, tooMany } = parseCaptureInput(
      "https://a.example.com/1\nhttps://b.example.com/2  https://a.example.com/1?utm_source=x\r\n\thttps://c.example.com",
    );
    expect(tooMany).toBe(false);
    expect(items.map((item) => (item.ok ? item.link.normalizedUrl : item.input))).toEqual([
      "https://a.example.com/1",
      "https://b.example.com/2",
      "https://c.example.com/",
    ]);
  });

  it("ignores prose around links in multi-word pastes", () => {
    const { items } = parseCaptureInput(
      "Worth reading: https://example.com/post, and also <https://example.org/x> (https://example.net/y).",
    );
    expect(items.map((item) => item.ok && item.link.url)).toEqual([
      "https://example.com/post",
      "https://example.org/x",
      "https://example.net/y",
    ]);
  });

  it("unwraps markdown links and quotes", () => {
    const { items } = parseCaptureInput('[Docs](https://nextjs.org/docs) "https://react.dev"');
    expect(items.map((item) => item.ok && item.link.url)).toEqual([
      "https://nextjs.org/docs",
      "https://react.dev/",
    ]);
  });

  it("keeps parentheses that belong to the URL", () => {
    const { items } = parseCaptureInput("https://en.wikipedia.org/wiki/Mercury_(planet)");
    expect(items[0]).toMatchObject({
      ok: true,
      link: { url: "https://en.wikipedia.org/wiki/Mercury_(planet)" },
    });
  });

  it("reports why each rejected link-like token failed", () => {
    const { items } = parseCaptureInput(
      "https://example.com http://10.0.0.1/x ftp://x.example.com",
    );
    expect(items).toEqual([
      expect.objectContaining({ ok: true }),
      { ok: false, input: "http://10.0.0.1/x", error: LINK_ERRORS.notPublic },
      { ok: false, input: "ftp://x.example.com", error: LINK_ERRORS.scheme },
    ]);
  });

  it("validates a single token even when it doesn't look like a link", () => {
    expect(parseCaptureInput("hello").items).toEqual([
      { ok: false, input: "hello", error: LINK_ERRORS.invalid },
    ]);
  });

  it("flags pastes with more links than one capture can take", () => {
    const text = Array.from(
      { length: MAX_LINKS_PER_CAPTURE + 1 },
      (_, i) => `https://e.example.com/${i}`,
    ).join("\n");
    expect(parseCaptureInput(text).tooMany).toBe(true);
  });

  it("returns nothing for blank input", () => {
    expect(parseCaptureInput("  \n ").items).toEqual([]);
  });
});

describe("address helpers", () => {
  it.each(["8.8.8.8", "93.184.215.14", "1.1.1.1", "100.63.255.255", "172.32.0.1"])(
    "%s is public",
    (address) => expect(isPublicIPv4(address)).toBe(true),
  );

  it.each([
    "0.0.0.0",
    "10.1.2.3",
    "100.64.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.0.0.192",
    "192.0.2.1",
    "192.168.1.1",
    "198.18.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "01.2.3.4",
    "1.2.3",
  ])("%s is not public", (address) => expect(isPublicIPv4(address)).toBe(false));

  it.each([
    ["localhost", true],
    ["foo.localhost", true],
    ["nas.local", true],
    ["db.internal", true],
    ["metadata", true],
    ["metadata.google.internal", true],
    ["intranet", true],
    ["example.com", false],
    ["fixtures.test", false],
  ])("isBlockedHostname(%s) = %s", (host, blocked) => {
    expect(isBlockedHostname(host)).toBe(blocked);
  });
});

describe("parseCaptureInput prose handling", () => {
  it("skips abbreviations and library names mid-sentence but keeps bare domains on their own line", () => {
    const { items } = parseCaptureInput(
      "Notes on Node.js, e.g. streams: https://nodejs.org/api/stream.html\nexample.com\ngithub.com/vercel/next.js",
    );
    expect(items.map((item) => item.ok && item.link.normalizedUrl)).toEqual([
      "https://nodejs.org/api/stream.html",
      "https://example.com/",
      "https://github.com/vercel/next.js",
    ]);
  });
});
