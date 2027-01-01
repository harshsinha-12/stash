import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { captureIdentity, parseSaveableUrl } = require("./.agent-context-built/url.js");
const cases = [
  ["direct", "https://Example.com:443/a#intro", "https://example.com/a"],
  ["direct", "https://example.com/a?UTM_source=x&fbCLID=y&gClId=z", "https://example.com/a"],
  [
    "direct",
    "https://example.com/a?gclid_extra=1&from=2&utm_=3",
    "https://example.com/a?gclid_extra=1&from=2",
  ],
  [
    "retained",
    "https://example.com/a?x=a%2fb&UTM_medium=1&x=%20&sig=a+b",
    "https://example.com/a?x=a%2fb&x=%20&sig=a+b",
  ],
  [
    "retained",
    "https://example.com/b?%75tm_source=1&key=%7e&download&KEY=42#x",
    "https://example.com/b?key=%7e&download&KEY=42",
  ],
  [
    "retained",
    "https://example.com/b?z=1&x=2&x=3&a=%E2%98%83",
    "https://example.com/b?z=1&x=2&x=3&a=%E2%98%83",
  ],
  ["invalid", "", null],
  ["invalid", "ftp://example.com/x", null],
  ["invalid", "https://first:pass@example.com/x", null],
  ["compatibility", "http://example.com/a", "http://example.com/a"],
  ["compatibility", "https://example.com:8443/Foo/", "https://example.com:8443/Foo/"],
  ["compatibility", "example.com/A", "https://example.com/A"],
];

const observations = cases.map(([group, input, expected]) => {
  const result = captureIdentity?.(input);
  return { group, input, actual: result ?? null, passed: result === expected };
});

const original = "https://example.com/book?utm_source=email#section";
const preserved = parseSaveableUrl(original);
observations.push({
  group: "compatibility",
  input: original,
  actual: preserved.ok ? preserved.url.href : null,
  passed: preserved.ok && preserved.url.href === original,
});

console.log(JSON.stringify(observations));
