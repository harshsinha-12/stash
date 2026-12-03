import { describe, expect, it } from "vitest";

import { parseSaveableUrl } from "./url";

describe("parseSaveableUrl", () => {
  it.each([
    ["https://arxiv.org/abs/1706.03762", "arxiv.org"],
    ["http://example.com/path?utm=1#top", "example.com"],
    ["  https://www.linkedin.com/posts/someone  ", "www.linkedin.com"],
  ])("accepts %s", (input, host) => {
    const result = parseSaveableUrl(input);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.url.hostname).toBe(host);
  });

  it("assumes https when the scheme is missing", () => {
    const result = parseSaveableUrl("nextjs.org/docs");
    expect(result).toMatchObject({ ok: true });
    if (result.ok) expect(result.url.href).toBe("https://nextjs.org/docs");
  });

  it.each([
    ["", "Paste a link to save it."],
    ["javascript:alert(1)", "Only http and https links can be saved."],
    ["ftp://files.example.com/a.pdf", "Only http and https links can be saved."],
    ["https://user:secret@example.com", "Remove the username or password from the link."],
    ["not a link", "That doesn't look like a link."],
    ["http://localhost:3000", "That doesn't look like a link."],
  ])("rejects %j", (input, message) => {
    expect(parseSaveableUrl(input)).toEqual({ ok: false, error: message });
  });
});
