import { isBlockedHostname, isPublicIPv4, parseIPv4 } from "@/lib/net/addresses";

/**
 * Link parsing and conservative normalization for capture. Runs in the browser
 * for instant feedback and again on the server, which is authoritative.
 *
 * - `url` is what we store and open: the link as pasted, minus credentials.
 * - `normalizedUrl` is the per-user dedupe key: lowercase scheme and host, no
 *   default port, no fragment (except `#!`/`#/` app routes), known tracking
 *   parameters removed. Everything else, including the order of the remaining
 *   query parameters, path case and trailing slashes, is preserved.
 */

export const MAX_URL_LENGTH = 2048;
export const MAX_LINKS_PER_CAPTURE = 50;

/** Ports a saved link may use. Others are rejected (no port scanning through the fetcher). */
export const ALLOWED_PORTS: ReadonlySet<string> = new Set(["", "80", "443", "8080", "8443"]);

export type ParsedLink = {
  /** The link to store and open (as pasted, normalized by the URL parser). */
  url: string;
  /** Dedupe key. */
  normalizedUrl: string;
  /** Lowercase host without a leading `www.`, for display and search. */
  domain: string;
};

export type LinkParseResult = { ok: true; link: ParsedLink } | { ok: false; error: string };

export const LINK_ERRORS = {
  empty: "Paste a link to save it.",
  tooLong: "That link is too long.",
  invalid: "That doesn't look like a link.",
  scheme: "Only http and https links can be saved.",
  credentials: "Remove the username or password from the link.",
  port: "Links on that port can't be saved.",
  notPublic: "Only links to public websites can be saved.",
  tooMany: `Paste up to ${MAX_LINKS_PER_CAPTURE} links at a time.`,
} as const;

/** Tracking parameters removed everywhere. Matched case-insensitively. */
const GLOBAL_TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "gclsrc",
  "dclid",
  "gbraid",
  "wbraid",
  "msclkid",
  "yclid",
  "twclid",
  "ttclid",
  "li_fat_id",
  "igshid",
  "igsh",
  "mc_cid",
  "mc_eid",
  "mkt_tok",
  "_hsenc",
  "_hsmi",
  "__hstc",
  "__hssc",
  "__hsfp",
  "hsctatracking",
  "_ga",
  "_gl",
  "srsltid",
  "vero_id",
  "oly_anon_id",
  "oly_enc_id",
  "rb_clickid",
  "wickedid",
]);

/** Parameters with tracking meaning on specific sites only (e.g. `t` is a timestamp on YouTube). */
const SITE_TRACKING_PARAMS: readonly { hosts: readonly string[]; params: readonly string[] }[] = [
  { hosts: ["youtube.com", "youtu.be"], params: ["si", "feature", "pp"] },
  { hosts: ["x.com", "twitter.com"], params: ["s", "t", "ref_src", "ref_url"] },
  {
    hosts: ["linkedin.com"],
    params: [
      "trk",
      "trackingid",
      "lipi",
      "refid",
      "midtoken",
      "midsig",
      "trkemail",
      "eid",
      "originalsubdomain",
      "rcm",
    ],
  },
  { hosts: ["open.spotify.com"], params: ["si", "nd", "context"] },
  { hosts: ["medium.com"], params: ["source", "sk"] },
  { hosts: ["substack.com"], params: ["r", "s", "triedredirect", "showwelcomeonshare"] },
  { hosts: ["reddit.com"], params: ["share_id", "rdt"] },
  { hosts: ["instagram.com"], params: ["img_index"] },
  {
    hosts: ["tiktok.com"],
    params: ["_r", "_t", "is_from_webapp", "sender_device", "sender_web_id"],
  },
];

function hostMatches(host: string, candidates: readonly string[]): boolean {
  return candidates.some((c) => host === c || host.endsWith(`.${c}`));
}

function isTrackingParam(name: string, host: string): boolean {
  const key = name.toLowerCase();
  if (key.startsWith("utm_") || GLOBAL_TRACKING_PARAMS.has(key)) return true;
  return SITE_TRACKING_PARAMS.some(
    (rule) => hostMatches(host, rule.hosts) && rule.params.includes(key),
  );
}

function paramName(segment: string): string {
  const raw = segment.split("=", 1)[0] ?? "";
  try {
    return decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    return raw;
  }
}

/** Lowercase host with any trailing dot removed. IPv6 hosts keep their brackets. */
function cleanHost(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, "");
}

export function displayDomain(hostname: string): string {
  return cleanHost(hostname).replace(/^www\./, "");
}

/** The dedupe key for an already validated http(s) URL. */
export function normalizeUrl(input: URL): string {
  const url = new URL(input.href);
  url.hostname = cleanHost(url.hostname);

  // Filter raw segments so the parameters we keep retain their exact encoding.
  const host = url.hostname;
  const kept = url.search
    .slice(1)
    .split("&")
    .filter((segment) => segment && !isTrackingParam(paramName(segment), host));
  url.search = kept.join("&");

  if (!/^#[!/]/.test(url.hash)) url.hash = "";
  return url.href;
}

const SCHEME = /^([a-z][a-z\d+.-]*):/i;
const NON_WEB_SCHEMES =
  /^(javascript|data|vbscript|file|blob|about|mailto|tel|sms|ftp|ftps|ws|wss|chrome|view-source|intent):/i;

/** Validates and normalizes one pasted link. */
export function parseLink(raw: string): LinkParseResult {
  const value = raw.trim();
  if (!value) return { ok: false, error: LINK_ERRORS.empty };
  if (value.length > MAX_URL_LENGTH) return { ok: false, error: LINK_ERRORS.tooLong };
  if (/\s/.test(value)) return { ok: false, error: LINK_ERRORS.invalid };

  const hasScheme = value.includes("://") || NON_WEB_SCHEMES.test(value);
  if (hasScheme && !/^https?:\/\//i.test(value)) {
    return { ok: false, error: SCHEME.test(value) ? LINK_ERRORS.scheme : LINK_ERRORS.invalid };
  }

  let url: URL;
  try {
    url = new URL(hasScheme ? value : `https://${value}`);
  } catch {
    return { ok: false, error: LINK_ERRORS.invalid };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, error: LINK_ERRORS.scheme };
  }
  if (url.username || url.password) return { ok: false, error: LINK_ERRORS.credentials };
  if (!ALLOWED_PORTS.has(url.port)) return { ok: false, error: LINK_ERRORS.port };

  const host = cleanHost(url.hostname);
  if (host.startsWith("[")) return { ok: false, error: LINK_ERRORS.notPublic };
  if (parseIPv4(host) !== null) {
    if (!isPublicIPv4(host)) return { ok: false, error: LINK_ERRORS.notPublic };
  } else if (!/^[a-z\d_-]+(\.[a-z\d_-]+)+$/.test(host) || /(^|\.)-|-(\.|$)/.test(host)) {
    return { ok: false, error: LINK_ERRORS.invalid };
  } else if (isBlockedHostname(host)) {
    return {
      ok: false,
      error: host.includes(".") ? LINK_ERRORS.notPublic : LINK_ERRORS.invalid,
    };
  }

  if (url.href.length > MAX_URL_LENGTH) return { ok: false, error: LINK_ERRORS.tooLong };
  return {
    ok: true,
    link: { url: url.href, normalizedUrl: normalizeUrl(url), domain: displayDomain(host) },
  };
}

/** Wrapping characters people paste around links: <https://…>, "https://…", (https://…). */
const WRAPPERS: readonly [string, string][] = [
  ["<", ">"],
  ['"', '"'],
  ["'", "'"],
  ["“", "”"],
  ["(", ")"],
  ["[", "]"],
];

const OPENERS: Record<string, string> = {
  "<": ">",
  "(": ")",
  "[": "]",
  '"': '"',
  "'": "'",
  "“": "”",
};

function count(value: string, char: string): number {
  return value.split(char).length - 1;
}

function unwrap(token: string): string {
  let value = token;
  for (let pass = 0; pass < 8; pass++) {
    const before = value;
    // Markdown links: [title](https://…) keep the URL.
    const markdown = /^\[[^\]]*\]\((.+)\)$/.exec(value);
    if (markdown?.[1]) value = markdown[1];
    // Trailing sentence punctuation.
    value = value.replace(/[.,;:!?'"”’]+$/, "");
    for (const [open, close] of WRAPPERS) {
      if (value.length > 2 && value.startsWith(open) && value.endsWith(close)) {
        value = value.slice(1, -1);
      }
    }
    // A closing bracket with no opening one, or an opener that is never closed.
    if (value.endsWith(")") && count(value, "(") < count(value, ")")) value = value.slice(0, -1);
    if (value.endsWith(">") && !value.includes("<")) value = value.slice(0, -1);
    const first = value[0];
    if (first && first in OPENERS) {
      const close = OPENERS[first] ?? "";
      if (close === first ? count(value, first) === 1 : count(value, first) > count(value, close)) {
        value = value.slice(1);
      }
    }
    if (value === before) return value;
  }
  return value;
}

const HAS_SCHEME = /^[a-z][a-z\d+.-]*:\/\//i;
const DOMAIN_LIKE = /^(www\.)?[a-z\d_-]+(\.[a-z\d_-]+)*\.[a-z]{2,}([/:?#]|$)/i;

/** In multi-word text: schemes and www. always count; bare domains need a path or their own line. */
function isCandidate(token: string, aloneOnLine: boolean): boolean {
  if (HAS_SCHEME.test(token) || /^www\./i.test(token)) return true;
  if (!DOMAIN_LIKE.test(token)) return false;
  return aloneOnLine || /[/?#]/.test(token);
}

export type CaptureInputItem =
  { ok: true; input: string; link: ParsedLink } | { ok: false; input: string; error: string };

export type CaptureInput = {
  items: CaptureInputItem[];
  /** True when the input had more links than one capture can take. */
  tooMany: boolean;
};

/**
 * Splits pasted text into links. A single token is validated as a link even
 * if it looks odd, so the person sees why it was rejected. In multi-token
 * pastes, words that are clearly not links ("see", "and") are ignored.
 * Duplicates (same normalized URL) are dropped, keeping the first.
 */
export function parseCaptureInput(text: string): CaptureInput {
  const lines = text.split(/\r?\n|\r/).map((line) =>
    line
      .split(/\s+/)
      .map(unwrap)
      .filter((token) => token.length > 0),
  );
  const tokens = lines.flat();

  const candidates =
    tokens.length <= 1
      ? tokens
      : lines.flatMap((line) => line.filter((token) => isCandidate(token, line.length === 1)));

  const items: CaptureInputItem[] = [];
  const seen = new Set<string>();
  for (const input of candidates) {
    const result = parseLink(input);
    if (result.ok) {
      if (seen.has(result.link.normalizedUrl)) continue;
      seen.add(result.link.normalizedUrl);
      items.push({ ok: true, input, link: result.link });
    } else if (!items.some((item) => item.input === input)) {
      items.push({ ok: false, input, error: result.error });
    }
  }

  const valid = items.filter((item) => item.ok).length;
  return { items, tooMany: valid > MAX_LINKS_PER_CAPTURE };
}
