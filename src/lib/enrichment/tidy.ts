import { displayDomain } from "@/lib/capture/url";

/**
 * Presentation tidying for extracted text: short brand names, titles without
 * the site's name repeated in them, and descriptions without shortened links
 * and the emoji they leave behind. Inputs are already sanitized (plain,
 * single-line text); these only remove redundancy, never add anything.
 */

/** Short brand names for well-known platforms, by registrable domain. */
const KNOWN_SITES: Record<string, string> = {
  "x.com": "X",
  "twitter.com": "X",
  "linkedin.com": "LinkedIn",
  "youtube.com": "YouTube",
  "youtu.be": "YouTube",
  "github.com": "GitHub",
  "gitlab.com": "GitLab",
  "medium.com": "Medium",
  "substack.com": "Substack",
  "arxiv.org": "arXiv",
  "reddit.com": "Reddit",
  "instagram.com": "Instagram",
  "facebook.com": "Facebook",
  "threads.net": "Threads",
  "news.ycombinator.com": "Hacker News",
  "open.spotify.com": "Spotify",
  "podcasts.apple.com": "Apple Podcasts",
  "vimeo.com": "Vimeo",
  "wikipedia.org": "Wikipedia",
  "coursera.org": "Coursera",
  "udemy.com": "Udemy",
};

/** Older names a platform still uses for itself, which mean the brand above. */
const ALIASES: Record<string, string[]> = { X: ["twitter"] };

/** The short brand name for a well-known host, e.g. "GitHub" for gist.github.com. */
export function knownSiteName(host: string): string | null {
  const domain = displayDomain(host);
  for (const [suffix, name] of Object.entries(KNOWN_SITES)) {
    if (domain === suffix || domain.endsWith(`.${suffix}`)) return name;
  }
  return null;
}

/** Lowercase words, ignoring punctuation and accents: "arXiv.org" → ["arxiv", "org"]. */
function words(value: string): string[] {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** True when `prefix` is the whole of `full`, or its first words ("MDN" of "MDN Web Docs"). */
function startsWithWords(full: string[], prefix: string[]): boolean {
  return (
    prefix.length > 0 &&
    prefix.length <= full.length &&
    prefix.every((word, index) => full[index] === word)
  );
}

/**
 * A short label for where a link is from. Platforms that describe themselves
 * verbosely get their brand name ("X (formerly Twitter)" → "X", "arXiv.org" →
 * "arXiv"); any other site keeps its own name. Without one, the known brand
 * for the host, or null (the card then shows the domain).
 */
export function brandSiteName(siteName: string | null, host: string): string | null {
  const known = knownSiteName(host);
  if (!siteName) return known;
  const name = siteName.replace(/\s*\((?:formerly|previously|now|fka)\b[^)]*\)\s*$/i, "").trim();
  if (!name) return known;
  if (known) {
    const nameWords = words(name);
    const brand = words(known);
    const aliases = (ALIASES[known] ?? []).map(words);
    if (
      startsWithWords(nameWords, brand) ||
      aliases.some((alias) => startsWithWords(nameWords, alias))
    ) {
      return known;
    }
  }
  return name;
}

// Second-level labels under country codes, as in example.co.uk or example.com.au.
const SECOND_LEVEL = new Set(["co", "com", "org", "net", "ac", "gov", "edu", "ne", "or"]);

// Separators sites put between a page title and their own name.
const SPACED_SEPARATOR = /\s+[-–—|·•]\s+/g;
const PREFIX_COLON = /^([^:]{1,60}):\s+/;

/**
 * Names a title segment may repeat: the page's site name, the short brand,
 * the domain ("react.dev") and its main label ("react").
 */
function siteIdentities(names: (string | null)[], host: string): string[][] {
  const domain = displayDomain(host);
  const labels = domain.split(".");
  // The registrable name: "react" of react.dev, "bbc" of bbc.co.uk.
  const secondLevel = labels.length >= 3 && SECOND_LEVEL.has(labels.at(-2)!);
  const main = labels.at(secondLevel ? -3 : -2) ?? labels[0];
  return [...names, knownSiteName(host), domain, main]
    .filter((name): name is string => !!name && name.trim().length > 0)
    .map(words)
    .filter((list) => list.length > 0);
}

function namesSite(segment: string, identities: string[][]): boolean {
  const segmentWords = words(segment);
  if (segmentWords.length === 0 || segmentWords.length > 6) return false;
  return identities.some((identity) => startsWithWords(identity, segmentWords));
}

/** Something worth showing is left: at least two letters or digits. */
function meaningful(text: string): boolean {
  return (text.match(/[\p{L}\p{N}]/gu) ?? []).length >= 2;
}

/**
 * Removes the site's own name from the start or end of a title, e.g.
 * "GitHub - supabase/supabase: The Postgres…" → "supabase/supabase: The
 * Postgres…" and "React v19 – React" → "React v19". Only a segment that
 * matches the site name or domain is removed, and only when something
 * meaningful remains.
 */
export function stripSiteFromTitle(
  title: string,
  { siteNames, host }: { siteNames: (string | null)[]; host: string },
): string {
  const identities = siteIdentities(siteNames, host);
  let result = title.trim();

  // Suffix: "Title | Site" (the last separator).
  const separators = [...result.matchAll(SPACED_SEPARATOR)];
  const last = separators.at(-1);
  if (last?.index !== undefined) {
    const head = result.slice(0, last.index);
    const tail = result.slice(last.index + last[0].length);
    if (meaningful(head) && namesSite(tail, identities)) result = head.trim();
  }

  // Prefix: "Site - Title" (the first separator) or "Site: Title".
  const first = result.match(new RegExp(SPACED_SEPARATOR.source));
  const colon = PREFIX_COLON.exec(result);
  const prefixEnd =
    first?.index !== undefined && (!colon || first.index < colon[1]!.length)
      ? { head: result.slice(0, first.index), rest: result.slice(first.index + first[0].length) }
      : colon
        ? { head: colon[1]!, rest: result.slice(colon[0].length) }
        : null;
  if (prefixEnd && meaningful(prefixEnd.rest) && namesSite(prefixEnd.head, identities)) {
    result = prefixEnd.rest.trim();
  }

  return meaningful(result) ? result : title.trim();
}

// Link shorteners whose bare links say nothing to a reader.
const SHORTENERS = [
  "t.co",
  "bit.ly",
  "lnkd.in",
  "buff.ly",
  "ow.ly",
  "tinyurl.com",
  "goo.gl",
  "is.gd",
  "rebrand.ly",
  "tiny.cc",
  "dlvr.it",
  "fb.me",
  "trib.al",
  "amzn.to",
  "spoti.fi",
  "apple.co",
  "wp.me",
  "cutt.ly",
  "rb.gy",
  "shorturl.at",
  "youtu.be",
];
const escaped = SHORTENERS.map((host) => host.replace(/\./g, "\\."));
const SHORT_LINK = new RegExp(
  `(?<![\\p{L}\\p{N}.-])(?:https?:\\/\\/)?(?:www\\.)?(?:${escaped.join("|")})\\/\\S*`,
  "giu",
);
// Any bare link carrying tracking parameters.
const TRACKED_LINK = /https?:\/\/\S+[?&](?:utm_[a-z]+|fbclid|gclid|mc_eid|igshid)=\S*/giu;
const REMOVED = "\u0000";
// A whitespace-separated token with no letters or digits: emoji, arrows, "...", "|".
const SYMBOLS = "[^\\p{L}\\p{N}\\s\\u0000]+";
const AROUND_REMOVED = new RegExp(
  `(?:(?<=^|\\s)${SYMBOLS}\\s+)*\\u0000(?:\\s+${SYMBOLS}(?=\\s|$))*`,
  "gu",
);
const TRAILING_SYMBOLS = new RegExp(`(?:\\s+${SYMBOLS})+$`, "u");
const TRAILING_JOINERS = /[\s:;,|–—-]+$/u;

/**
 * Drops shortened and tracking links (t.co, bit.ly, lnkd.in…) along with the
 * emoji and ellipses around them, and trailing fragments with no words, e.g.
 * "The Postgres development platform. 🌐 https://t.co/kHss ⭐ ..." → "The
 * Postgres development platform." Null when nothing readable is left.
 */
export function tidyDescription(text: string): string | null {
  let result = text.replace(SHORT_LINK, REMOVED).replace(TRACKED_LINK, REMOVED);
  result = result.replace(AROUND_REMOVED, " ");
  result = result.replace(/\s+/g, " ").trim();
  // Repeat: removing one trailing fragment can expose another ("read more: ⭐ …").
  for (let previous = ""; previous !== result;) {
    previous = result;
    result = result.replace(TRAILING_SYMBOLS, "").replace(TRAILING_JOINERS, "");
  }
  result = result.replace(/^[\s:;,|–—-]+/u, "").trim();
  return meaningful(result) ? result : null;
}
