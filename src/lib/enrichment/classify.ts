import type { ContentType } from "@/lib/capture/types";

import type { FieldSource } from "./types";

/**
 * Content type inference. Specific URL patterns win (they are the most
 * reliable signal), then what the response says about itself (MIME type,
 * JSON-LD, citation meta, og:type), then text heuristics.
 */

type UrlRule = { hosts: readonly string[]; path?: RegExp; type: ContentType };

const GITHUB_RESERVED =
  /^\/(about|apps|collections|customer-stories|enterprise|events|explore|features|login|join|marketplace|orgs|pricing|readme|search|security|settings|site|sponsors|team|topics|trending|resources|solutions|signup|organizations|notifications|new|codespaces|copilot|pulls|issues)(\/|$)/i;

const URL_RULES: readonly UrlRule[] = [
  // Video
  { hosts: ["youtube.com"], path: /^\/(watch|shorts\/|live\/|embed\/)/, type: "video" },
  { hosts: ["youtu.be"], path: /^\/[\w-]{6,}/, type: "video" },
  { hosts: ["vimeo.com"], path: /^\/\d+/, type: "video" },
  { hosts: ["loom.com"], path: /^\/(share|embed)\//, type: "video" },
  { hosts: ["twitch.tv"], path: /^\/videos\//, type: "video" },
  { hosts: ["ted.com"], path: /^\/talks\//, type: "video" },
  { hosts: ["dailymotion.com"], path: /^\/video\//, type: "video" },
  { hosts: ["tiktok.com"], path: /^\/@[^/]+\/video\//, type: "video" },
  // Podcasts
  { hosts: ["podcasts.apple.com"], path: /\/podcast\//, type: "podcast" },
  { hosts: ["open.spotify.com"], path: /^\/(episode|show)\//, type: "podcast" },
  { hosts: ["overcast.fm"], path: /^\/\+/, type: "podcast" },
  { hosts: ["pca.st", "pocketcasts.com", "castbox.fm"], type: "podcast" },
  { hosts: ["podcasts.google.com"], type: "podcast" },
  // Papers
  { hosts: ["arxiv.org"], path: /^\/(abs|pdf|html)\//, type: "paper" },
  { hosts: ["doi.org", "dx.doi.org"], path: /^\/10\./, type: "paper" },
  { hosts: ["openreview.net"], path: /^\/(forum|pdf)/, type: "paper" },
  { hosts: ["papers.ssrn.com"], type: "paper" },
  { hosts: ["semanticscholar.org"], path: /^\/paper\//, type: "paper" },
  {
    hosts: ["dl.acm.org", "science.org", "onlinelibrary.wiley.com"],
    path: /^\/doi\//,
    type: "paper",
  },
  { hosts: ["ieeexplore.ieee.org"], path: /^\/(abstract\/)?document\//, type: "paper" },
  { hosts: ["biorxiv.org", "medrxiv.org"], path: /^\/content\//, type: "paper" },
  { hosts: ["proceedings.neurips.cc", "papers.nips.cc", "proceedings.mlr.press"], type: "paper" },
  { hosts: ["aclanthology.org"], path: /^\/[\w.-]+\d/, type: "paper" },
  { hosts: ["jstor.org"], path: /^\/stable\//, type: "paper" },
  { hosts: ["pubmed.ncbi.nlm.nih.gov"], path: /^\/\d+/, type: "paper" },
  { hosts: ["ncbi.nlm.nih.gov"], path: /^\/pmc\/articles\//, type: "paper" },
  { hosts: ["researchgate.net"], path: /^\/publication\//, type: "paper" },
  { hosts: ["nature.com"], path: /^\/articles\//, type: "paper" },
  // Courses
  {
    hosts: ["coursera.org"],
    path: /^\/(learn|specializations|professional-certificates|programs|projects)\//,
    type: "course",
  },
  { hosts: ["udemy.com"], path: /^\/course\//, type: "course" },
  {
    hosts: ["edx.org"],
    path: /^\/(course|learn|professional-certificate|certificates)\//,
    type: "course",
  },
  { hosts: ["udacity.com"], path: /^\/course\//, type: "course" },
  {
    hosts: ["egghead.io", "frontendmasters.com", "pluralsight.com", "datacamp.com"],
    path: /^\/courses\//,
    type: "course",
  },
  { hosts: ["skillshare.com"], path: /\/classes\//, type: "course" },
  { hosts: ["ocw.mit.edu"], path: /^\/courses\//, type: "course" },
  {
    hosts: ["deeplearning.ai"],
    path: /^\/(short-courses|courses|specializations)\//,
    type: "course",
  },
  { hosts: ["codecademy.com"], path: /^\/learn\//, type: "course" },
  { hosts: ["course.fast.ai"], type: "course" },
  { hosts: ["linkedin.com"], path: /^\/learning\/[^/]+/, type: "course" },
  { hosts: ["khanacademy.org"], path: /^\/[^/]+\/[^/]+/, type: "course" },
  // Social
  {
    hosts: ["x.com", "twitter.com", "mobile.twitter.com"],
    path: /^\/[^/]+\/status\/\d+/,
    type: "social_post",
  },
  {
    hosts: ["x.com", "twitter.com"],
    path: /^\/(i\/article|[^/]+\/article)\/\d+/,
    type: "social_article",
  },
  { hosts: ["linkedin.com"], path: /^\/(posts|feed\/update)\//, type: "social_post" },
  { hosts: ["linkedin.com"], path: /^\/pulse\//, type: "social_article" },
  { hosts: ["threads.net", "threads.com"], path: /^\/@[^/]+\/post\//, type: "social_post" },
  { hosts: ["bsky.app"], path: /^\/profile\/[^/]+\/post\//, type: "social_post" },
  { hosts: ["reddit.com"], path: /^\/r\/[^/]+\/comments\//, type: "social_post" },
  { hosts: ["news.ycombinator.com"], path: /^\/item/, type: "social_post" },
  { hosts: ["facebook.com"], path: /\/(posts|permalink|videos)\//, type: "social_post" },
  { hosts: ["instagram.com"], path: /^\/(p|reel|reels)\//, type: "social_post" },
  // Inspiration
  { hosts: ["dribbble.com"], path: /^\/shots\//, type: "inspiration" },
  { hosts: ["behance.net"], path: /^\/gallery\//, type: "inspiration" },
  { hosts: ["pinterest.com"], path: /^\/pin\//, type: "inspiration" },
  { hosts: ["awwwards.com"], path: /^\/sites\//, type: "inspiration" },
  { hosts: ["unsplash.com"], path: /^\/photos\//, type: "inspiration" },
  {
    hosts: [
      "mobbin.com",
      "land-book.com",
      "siteinspire.com",
      "savee.it",
      "cosmos.so",
      "are.na",
      "godly.website",
      "lapa.ninja",
      "onepagelove.com",
      "minimal.gallery",
    ],
    type: "inspiration",
  },
  // Tools
  { hosts: ["producthunt.com"], path: /^\/(posts|products)\//, type: "tool" },
  { hosts: ["chromewebstore.google.com"], path: /^\/detail\//, type: "tool" },
  { hosts: ["chrome.google.com"], path: /^\/webstore\/detail\//, type: "tool" },
  { hosts: ["apps.apple.com"], path: /\/app\//, type: "tool" },
  { hosts: ["play.google.com"], path: /^\/store\/apps\/details/, type: "tool" },
  { hosts: ["addons.mozilla.org"], path: /\/addon\//, type: "tool" },
  { hosts: ["marketplace.visualstudio.com"], path: /^\/items/, type: "tool" },
  { hosts: ["huggingface.co"], path: /^\/spaces\/[^/]+\/[^/]+/, type: "tool" },
  // Repositories
  { hosts: ["huggingface.co"], path: /^\/datasets\/[^/]+\/[^/]+/, type: "repository" },
  { hosts: ["npmjs.com"], path: /^\/package\//, type: "repository" },
  { hosts: ["pypi.org"], path: /^\/project\//, type: "repository" },
  { hosts: ["crates.io"], path: /^\/crates\//, type: "repository" },
  { hosts: ["pkg.go.dev"], path: /^\/[^/]+\.[^/]+\//, type: "repository" },
  // Articles
  { hosts: ["substack.com"], path: /^\/p\//, type: "article" },
  { hosts: ["medium.com"], path: /^\/(@[^/]+\/)?[^/]+-[0-9a-f]{8,}$/, type: "article" },
  { hosts: ["dev.to"], path: /^\/[^/]+\/[^/]+-\w+$/, type: "article" },
  { hosts: ["hashnode.dev", "mirror.xyz"], path: /^\/[^/]+/, type: "article" },
  { hosts: ["wikipedia.org"], path: /^\/wiki\/[^:]+$/, type: "article" },
];

function hostIs(host: string, candidates: readonly string[]): boolean {
  return candidates.some((c) => host === c || host.endsWith(`.${c}`));
}

/** Content type implied by the URL alone, if any. */
export function classifyUrl(url: URL): ContentType | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const path = url.pathname;

  if (/\.pdf$/i.test(path)) return "paper";

  for (const rule of URL_RULES) {
    if (hostIs(host, rule.hosts) && (!rule.path || rule.path.test(path))) return rule.type;
  }

  // Code hosts: /owner/repo (GitHub, GitLab, Bitbucket, Codeberg) and Hugging Face models.
  if (hostIs(host, ["github.com", "gitlab.com", "bitbucket.org", "codeberg.org"])) {
    if (!GITHUB_RESERVED.test(path) && /^\/[^/]+\/[^/]+/.test(path)) return "repository";
  }
  if (
    host === "huggingface.co" &&
    /^\/(?!docs|blog|learn|papers|models|datasets|spaces|pricing)[^/]+\/[^/]+/.test(path)
  ) {
    return "repository";
  }
  // Fediverse posts: /@user/1234567890
  if (/^\/@[\w.-]+\/\d{6,}$/.test(path)) return "social_post";
  return null;
}

const JSON_LD_TYPES: readonly [RegExp, ContentType][] = [
  [/^(Scholarly|MedicalScholarly)Article$/, "paper"],
  [/^Course(Instance)?$/, "course"],
  [/^(VideoObject|Movie|TVEpisode|Clip)$/, "video"],
  [/^(PodcastEpisode|PodcastSeries|AudioObject|RadioEpisode)$/, "podcast"],
  [/^SoftwareSourceCode$/, "repository"],
  [/^(SoftwareApplication|WebApplication|MobileApplication)$/, "tool"],
  [/^(SocialMediaPosting|DiscussionForumPosting)$/, "social_post"],
  [
    /^(Article|NewsArticle|BlogPosting|TechArticle|Report|AnalysisNewsArticle|OpinionNewsArticle)$/,
    "article",
  ],
];

export type ClassifySignals = {
  url: URL;
  mime: string;
  ogType: string | null;
  jsonLdTypes: string[];
  hasCitationMeta: boolean;
  hasPublishedDate: boolean;
  wordCount: number;
};

export function classify(signals: ClassifySignals): { type: ContentType; source: FieldSource } {
  const fromUrl = classifyUrl(signals.url);
  if (fromUrl) return { type: fromUrl, source: "url" };

  const { mime } = signals;
  if (mime === "application/pdf") return { type: "paper", source: "url" };
  if (mime.startsWith("image/")) return { type: "inspiration", source: "url" };
  if (mime.startsWith("video/")) return { type: "video", source: "url" };
  if (mime.startsWith("audio/")) return { type: "podcast", source: "url" };

  for (const type of signals.jsonLdTypes) {
    const match = JSON_LD_TYPES.find(([pattern]) => pattern.test(type));
    if (match) return { type: match[1], source: "json_ld" };
  }

  if (signals.hasCitationMeta) return { type: "paper", source: "html" };

  const ogType = signals.ogType?.toLowerCase() ?? "";
  if (ogType.startsWith("video")) return { type: "video", source: "og" };
  if (ogType === "article") return { type: "article", source: "og" };

  const isRoot = signals.url.pathname === "/" && !signals.url.search;
  if (isRoot) return { type: "website", source: ogType ? "og" : "url" };

  if (signals.wordCount >= 600 || (signals.hasPublishedDate && signals.wordCount >= 250)) {
    return { type: "article", source: "html" };
  }
  if (ogType === "website" || ogType === "profile") return { type: "website", source: "og" };
  return { type: "other", source: "html" };
}

/** Types where a reading-time estimate makes sense. */
export const READABLE_TYPES: ReadonlySet<ContentType> = new Set([
  "article",
  "social_article",
  "paper",
]);
