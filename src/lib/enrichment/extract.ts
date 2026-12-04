import { load, type CheerioAPI } from "cheerio";

import { classify, classifyUrl, READABLE_TYPES } from "./classify";
import { isLoginWall } from "./login-wall";
import { cleanDate, cleanText, cleanUrl, durationToMinutes, truncateText } from "./sanitize";
import { brandSiteName, knownSiteName, stripSiteFromTitle, tidyDescription } from "./tidy";
import {
  FIELD_LIMITS,
  type ExtractedMetadata,
  type FieldSource,
  type MetadataField,
  type MetadataFields,
  type OriginalField,
} from "./types";

/**
 * Metadata extraction with Cheerio. Cheerio only parses: no scripts run, no
 * subresources load. For every field, Open Graph is tried first, then Twitter
 * Cards, JSON-LD and plain HTML, then values derived from the URL.
 */

/** A field value, its source and, when tidying changed it, the text as the page had it. */
type Candidate<T> = { value: T | null; source: FieldSource; raw?: string | null };

function pick<T>(...candidates: Candidate<T>[]): Candidate<T> | null {
  return (
    candidates.find((candidate) => candidate.value !== null && candidate.value !== undefined) ??
    null
  );
}

// ---------------------------------------------------------------------------------------------
// Meta tags
// ---------------------------------------------------------------------------------------------

type MetaMap = Map<string, string[]>;

function readMeta($: CheerioAPI): MetaMap {
  const meta: MetaMap = new Map();
  $("meta").each((_, element) => {
    const el = $(element);
    const content = el.attr("content");
    if (content === undefined) return;
    for (const attr of ["property", "name", "itemprop"]) {
      const key = el.attr(attr)?.trim().toLowerCase();
      if (!key) continue;
      const list = meta.get(key) ?? [];
      if (list.length < 20) list.push(content);
      meta.set(key, list);
    }
  });
  return meta;
}

function first(meta: MetaMap, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = meta.get(key)?.find((v) => v.trim() !== "");
    if (value !== undefined) return value;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// JSON-LD
// ---------------------------------------------------------------------------------------------

type JsonObject = Record<string, unknown>;

const JSON_LD_PRIORITY = [
  /^(Scholarly|MedicalScholarly)Article$/,
  /^(Article|NewsArticle|BlogPosting|TechArticle|Report|AnalysisNewsArticle|OpinionNewsArticle)$/,
  /^(VideoObject|Movie|TVEpisode|Clip)$/,
  /^Course(Instance)?$/,
  /^(PodcastEpisode|PodcastSeries|AudioObject|RadioEpisode)$/,
  /^SoftwareSourceCode$/,
  /^(SoftwareApplication|WebApplication|MobileApplication)$/,
  /^(SocialMediaPosting|DiscussionForumPosting)$/,
  /^(Book|Recipe|Product|Event|HowTo|CreativeWork)$/,
  /^(WebPage|ItemPage|AboutPage|CollectionPage|ProfilePage|WebSite)$/,
];

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function typesOf(node: JsonObject): string[] {
  const raw = node["@type"];
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .filter((t): t is string => typeof t === "string")
    .map((t) => t.replace(/^https?:\/\/schema\.org\//i, "").trim());
}

function readJsonLd($: CheerioAPI): JsonObject[] {
  const nodes: JsonObject[] = [];
  const visit = (value: unknown, depth: number) => {
    if (depth > 4 || nodes.length > 50) return;
    if (Array.isArray(value)) {
      for (const item of value.slice(0, 50)) visit(item, depth + 1);
    } else if (isObject(value)) {
      if (typesOf(value).length > 0) nodes.push(value);
      if (Array.isArray(value["@graph"])) visit(value["@graph"], depth + 1);
    }
  };
  $('script[type="application/ld+json"]').each((_, element) => {
    const text = $(element).text();
    if (!text || text.length > 500_000) return;
    try {
      visit(JSON.parse(text.trim().replace(/^<!--/, "").replace(/-->$/, "")), 0);
    } catch {
      // Malformed JSON-LD is common; ignore it.
    }
  });
  return nodes;
}

function primaryNode(nodes: JsonObject[]): JsonObject | null {
  for (const pattern of JSON_LD_PRIORITY) {
    const node = nodes.find((n) => typesOf(n).some((t) => pattern.test(t)));
    if (node) return node;
  }
  return null;
}

function ldString(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return ldString(value[0]);
  if (isObject(value)) {
    if (typeof value.name === "string") return value.name;
    if (typeof value["@value"] === "string") return value["@value"];
  }
  return null;
}

function ldImage(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return ldImage(value[0]);
  if (isObject(value)) {
    if (typeof value.url === "string") return value.url;
    if (typeof value.contentUrl === "string") return value.contentUrl;
  }
  return null;
}

function ldAuthors(value: unknown): string | null {
  const list = Array.isArray(value) ? value : [value];
  const names = list
    .map((item) => ldString(item))
    .filter((name): name is string => !!name && !/^https?:\/\//i.test(name.trim()));
  if (names.length === 0) return null;
  return names.length > 3 ? `${names.slice(0, 3).join(", ")} et al.` : names.join(", ");
}

// ---------------------------------------------------------------------------------------------
// HTML helpers
// ---------------------------------------------------------------------------------------------

function iconCandidates($: CheerioAPI): { href: string; score: number }[] {
  const icons: { href: string; score: number }[] = [];
  $("link[rel][href]").each((_, element) => {
    const el = $(element);
    const rel = (el.attr("rel") ?? "").toLowerCase().split(/\s+/);
    const href = el.attr("href") ?? "";
    if (!href) return;
    const type = (el.attr("type") ?? "").toLowerCase();
    const size = Number((el.attr("sizes") ?? "").split(/x/i)[0]) || 0;
    let score = -1;
    if (rel.includes("icon")) {
      score =
        type.includes("svg") || href.endsWith(".svg") ? 90 : size >= 32 ? 80 : size > 0 ? 60 : 70;
    } else if (rel.includes("apple-touch-icon") || rel.includes("apple-touch-icon-precomposed")) {
      score = 50;
    }
    if (score >= 0) icons.push({ href, score });
  });
  return icons.sort((a, b) => b.score - a.score);
}

/** Typical adult silent reading speed for non-fiction. */
const WORDS_PER_MINUTE = 230;

const NON_CONTENT =
  "script, style, noscript, template, svg, iframe, nav, header, footer, aside, form, button";

function countWords(text: string): number {
  const latin = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
  // CJK scripts have no spaces; roughly two characters per word.
  const cjk =
    text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)
      ?.length ?? 0;
  return latin - Math.min(latin, cjk) + Math.round(cjk / 2);
}

function mainText($: CheerioAPI): string {
  const root = $("article").first().length
    ? $("article").first()
    : $("main, [role=main]").first().length
      ? $("main, [role=main]").first()
      : $("body");
  const clone = root.clone();
  clone.find(NON_CONTENT).remove();
  return clone.text();
}

// ---------------------------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------------------------

export type HtmlInput = {
  html: string;
  /** The URL the person saved. */
  requestedUrl: string;
  /** The URL after redirects (used to resolve relative links). */
  finalUrl: string;
  status: number;
  mime?: string;
  now?: number;
};

function isOriginalField(key: MetadataField): key is OriginalField {
  return key === "title" || key === "description" || key === "site_name";
}

class FieldSet {
  readonly fields: Partial<MetadataFields> = {};
  readonly provenance: Partial<Record<MetadataField, FieldSource>> = {};
  readonly originals: Partial<Record<OriginalField, string>> = {};

  set<K extends MetadataField>(key: K, candidate: Candidate<MetadataFields[K]> | null) {
    if (!candidate || candidate.value === null || candidate.value === undefined) return;
    this.fields[key] = candidate.value;
    this.provenance[key] = candidate.source;
    if (candidate.raw && candidate.raw !== candidate.value && isOriginalField(key)) {
      this.originals[key] = candidate.raw;
    }
  }

  result(blocked: boolean): ExtractedMetadata {
    return {
      fields: this.fields,
      provenance: this.provenance,
      originals: this.originals,
      status: this.fields.title && !blocked ? "ready" : "partial",
      blocked,
    };
  }
}

export function extractFromHtml(input: HtmlInput): ExtractedMetadata {
  const requested = new URL(input.requestedUrl);
  const final = new URL(input.finalUrl);
  const $ = load(input.html);
  const meta = readMeta($);
  const nodes = readJsonLd($);
  const ld = primaryNode(nodes);

  const baseHref = $("base[href]").first().attr("href");
  const base = cleanUrl(baseHref, final.href) ?? final.href;
  const text = (value: unknown, max: number) => cleanText(value, max);
  const url = (value: unknown) => cleanUrl(value, base);

  const htmlTitle = text(
    $("head > title").first().text() || $("title").first().text(),
    FIELD_LIMITS.title,
  );

  const title = pick(
    { value: text(first(meta, "og:title"), FIELD_LIMITS.title), source: "og" },
    { value: text(first(meta, "twitter:title"), FIELD_LIMITS.title), source: "twitter_card" },
    {
      value: text(ld && (ldString(ld.headline) ?? ldString(ld.name)), FIELD_LIMITS.title),
      source: "json_ld",
    },
    {
      value: text(first(meta, "citation_title", "dc.title", "dcterms.title"), FIELD_LIMITS.title),
      source: "html",
    },
    { value: htmlTitle, source: "html" },
  );

  /** Tidied before it is cut, so a cut never leaves half a link behind. */
  const describe = (value: unknown, source: FieldSource): Candidate<string> => {
    const raw = cleanText(value, FIELD_LIMITS.description * 4);
    const tidy = raw && tidyDescription(raw);
    return {
      value: tidy ? truncateText(tidy, FIELD_LIMITS.description) : null,
      raw: raw && truncateText(raw, FIELD_LIMITS.description),
      source,
    };
  };
  const description = pick(
    describe(first(meta, "og:description"), "og"),
    describe(first(meta, "twitter:description"), "twitter_card"),
    describe(ld && ldString(ld.description), "json_ld"),
    describe(
      first(meta, "description", "dc.description", "dcterms.abstract", "citation_abstract"),
      "html",
    ),
  );

  const wordCount = countWords(mainText($));
  const hasPasswordField = $('input[type="password"]').length > 0;
  const blocked = isLoginWall({
    requestedUrl: requested,
    finalUrl: final,
    status: input.status,
    title: title?.value ?? null,
    description: description?.value ?? null,
    hasPasswordField,
    wordCount,
  });

  const out = new FieldSet();

  // Site identity is safe to keep even on a login wall.
  const pageSiteName = pick(
    { value: text(first(meta, "og:site_name"), FIELD_LIMITS.site_name), source: "og" },
    {
      value: text(
        ld && isObject(ld.publisher) ? ldString(ld.publisher) : null,
        FIELD_LIMITS.site_name,
      ),
      source: "json_ld",
    },
    {
      value: text(
        first(meta, "application-name", "apple-mobile-web-app-title"),
        FIELD_LIMITS.site_name,
      ),
      source: "html",
    },
    { value: knownSiteName(final.hostname) ?? knownSiteName(requested.hostname), source: "url" },
  );
  const siteName: Candidate<string> | null = pageSiteName && {
    value: brandSiteName(pageSiteName.value, final.hostname),
    raw: pageSiteName.value,
    source: pageSiteName.source,
  };
  out.set("site_name", siteName);

  const icon = iconCandidates($)
    .map((candidate) => url(candidate.href))
    .find((href): href is string => href !== null);
  out.set(
    "favicon_url",
    pick(
      { value: icon ?? null, source: "html" },
      { value: url(`${final.origin}/favicon.ico`), source: "url" },
    ),
  );

  const ogType = first(meta, "og:type");
  const jsonLdTypes = nodes.flatMap(typesOf);
  const published = pick(
    {
      value: cleanDate(
        first(meta, "article:published_time", "og:published_time", "video:release_date"),
        input.now,
      ),
      source: "og",
    },
    {
      value: cleanDate(ld && (ldString(ld.datePublished) ?? ldString(ld.uploadDate)), input.now),
      source: "json_ld",
    },
    {
      value: cleanDate(
        first(
          meta,
          "citation_publication_date",
          "citation_date",
          "citation_online_date",
          "dc.date",
          "dcterms.date",
          "date",
          "pubdate",
          "publish-date",
          "sailthru.date",
          "parsely-pub-date",
        ) ??
          $("article time[datetime]").first().attr("datetime") ??
          null,
        input.now,
      ),
      source: "html",
    },
  );

  const contentType = blocked
    ? { type: classifyUrl(requested) ?? classifyUrl(final) ?? "other", source: "url" as const }
    : classify({
        url: requested,
        mime: input.mime ?? "text/html",
        ogType,
        jsonLdTypes,
        hasCitationMeta: meta.has("citation_title"),
        hasPublishedDate: !!published,
        wordCount,
      });
  out.set("content_type", { value: contentType.type, source: contentType.source });

  if (blocked) return out.result(true);

  out.set(
    "title",
    title?.value
      ? {
          value: stripSiteFromTitle(title.value, {
            siteNames: [pageSiteName?.value ?? null, siteName?.value ?? null],
            host: final.hostname,
          }),
          raw: title.value,
          source: title.source,
        }
      : null,
  );
  out.set("description", description);

  out.set(
    "thumbnail_url",
    pick(
      { value: url(first(meta, "og:image:secure_url", "og:image", "og:image:url")), source: "og" },
      { value: url(first(meta, "twitter:image", "twitter:image:src")), source: "twitter_card" },
      { value: url(ld && (ldImage(ld.image) ?? ldImage(ld.thumbnailUrl))), source: "json_ld" },
      { value: url($('link[rel="image_src"]').attr("href")), source: "html" },
    ),
  );

  const articleAuthor = first(meta, "article:author");
  out.set(
    "author",
    pick(
      {
        value:
          articleAuthor && !/^https?:\/\//i.test(articleAuthor.trim())
            ? text(articleAuthor, FIELD_LIMITS.author)
            : null,
        source: "og",
      },
      {
        value: text(ld && ldAuthors(ld.author ?? ld.creator), FIELD_LIMITS.author),
        source: "json_ld",
      },
      {
        value: text(
          first(meta, "author", "dc.creator", "parsely-author", "sailthru.author") ??
            (meta.get("citation_author")?.length
              ? ldAuthors(meta.get("citation_author")?.map((name) => ({ name })))
              : null),
          FIELD_LIMITS.author,
        ),
        source: "html",
      },
    ),
  );

  out.set("published_at", published);

  const duration = pick(
    {
      value: durationToMinutes(
        first(meta, "og:video:duration", "video:duration", "music:duration"),
      ),
      source: "og",
    },
    { value: durationToMinutes(ld && (ld.duration ?? ld.timeRequired)), source: "json_ld" },
  );
  if (
    duration &&
    (contentType.type === "video" ||
      contentType.type === "podcast" ||
      contentType.type === "course")
  ) {
    out.set("estimated_minutes", duration);
  } else if (READABLE_TYPES.has(contentType.type) && wordCount >= 200) {
    out.set("estimated_minutes", {
      value: Math.max(1, Math.round(wordCount / WORDS_PER_MINUTE)),
      source: "html",
    });
  }

  return out.result(false);
}

export type NonHtmlInput = {
  requestedUrl: string;
  finalUrl: string;
  mime: string;
};

/** Metadata for responses we don't parse (PDFs, images, media, other files). */
export function extractWithoutBody(input: NonHtmlInput): ExtractedMetadata {
  const requested = new URL(input.requestedUrl);
  const final = new URL(input.finalUrl);
  const out = new FieldSet();
  const contentType = classify({
    url: requested,
    mime: input.mime,
    ogType: null,
    jsonLdTypes: [],
    hasCitationMeta: false,
    hasPublishedDate: false,
    wordCount: 0,
  });
  out.set("content_type", { value: contentType.type, source: contentType.source });
  out.set("site_name", { value: knownSiteName(final.hostname), source: "url" });
  out.set("favicon_url", {
    value: cleanUrl(`${final.origin}/favicon.ico`, final.href),
    source: "url",
  });
  if (input.mime.startsWith("image/")) {
    out.set("thumbnail_url", { value: cleanUrl(final.href, final.href), source: "url" });
  }
  return out.result(false);
}

/** URL-only metadata when the page could not be fetched at all. */
export function extractFromUrl(requestedUrl: string): ExtractedMetadata {
  const requested = new URL(requestedUrl);
  const out = new FieldSet();
  const type = classifyUrl(requested);
  if (type) out.set("content_type", { value: type, source: "url" });
  out.set("site_name", { value: knownSiteName(requested.hostname), source: "url" });
  return out.result(false);
}
