import { parseLink } from "@/lib/capture/url";

/**
 * Page content is untrusted. Every string stored from a page goes through
 * these helpers: plain text only (no markup, control or direction-override
 * characters), bounded length, and URLs restricted to public http(s).
 */

// Control characters (except tab/newline, which collapse to spaces below).
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
// Bidi overrides/isolates and zero-width characters used for spoofing, plus U+FFFD.
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u061C\u180E\uFFFD]/g;
const TAGS = /<\/?[a-z][^<>]*>/gi;
const SCRIPT_BLOCKS = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;

/** Plain, single-line text capped at `max` characters, or null when empty. */
export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  let text = value
    .normalize("NFC")
    .replace(SCRIPT_BLOCKS, " ")
    .replace(TAGS, " ")
    .replace(CONTROL, " ")
    .replace(INVISIBLE, "");
  text = text.replace(/\s+/g, " ").trim();
  if (!text || !/[\p{L}\p{N}]/u.test(text)) return null;
  return truncateText(text, max);
}

/** Cuts text to `max` characters on a word boundary, ending with "…". */
export function truncateText(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:–—-]+$/, "")}…`;
}

/**
 * An absolute, public http(s) URL for an image or icon, resolved against the
 * page URL. Rejects data:, javascript:, credentials, private hosts and odd
 * ports, so a stored thumbnail can never point a reader's browser at their
 * own network.
 */
export function cleanUrl(value: unknown, base: string): string | null {
  if (typeof value !== "string") return null;
  const raw = value.replace(INVISIBLE, "").trim();
  if (!raw || raw.length > 2048) return null;
  let absolute: URL;
  try {
    absolute = new URL(raw, base);
  } catch {
    return null;
  }
  if (absolute.protocol !== "http:" && absolute.protocol !== "https:") return null;
  const parsed = parseLink(absolute.href);
  return parsed.ok ? parsed.link.url : null;
}

/** ISO timestamp for plausible publication dates (1900 to two days from now). */
export function cleanDate(value: unknown, now = Date.now()): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  if (!text) return null;
  // Bare years and year-months are too vague to be useful.
  if (/^\d{4}(-\d{2})?$/.test(text)) return null;
  // Date-only and offset-less ISO values are read as UTC, so results don't depend on the server's zone.
  const dateOnly = /^(\d{4})[-/](\d{2})[-/](\d{2})$/.exec(text);
  const time = dateOnly
    ? Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : Date.parse(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(text) ? `${text}Z` : text);
  if (Number.isNaN(time)) return null;
  if (time < Date.UTC(1900, 0, 1) || time > now + 2 * 86_400_000) return null;
  return new Date(time).toISOString();
}

/** Parses ISO 8601 durations (PT1H2M3S, P1DT2H) and plain seconds into minutes (1..100000). */
export function durationToMinutes(value: unknown): number | null {
  let seconds: number | null = null;
  if (typeof value === "number" && Number.isFinite(value)) seconds = value;
  else if (typeof value === "string") {
    const text = value.trim();
    if (/^\d+(\.\d+)?$/.test(text)) seconds = Number(text);
    else {
      const match =
        /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(
          text,
        );
      if (match && match.slice(1).some(Boolean)) {
        const [, d = "0", h = "0", m = "0", s = "0"] = match;
        seconds = Number(d) * 86_400 + Number(h) * 3_600 + Number(m) * 60 + Number(s);
      }
    }
  }
  if (seconds === null || seconds <= 0) return null;
  return Math.min(100_000, Math.max(1, Math.round(seconds / 60)));
}
