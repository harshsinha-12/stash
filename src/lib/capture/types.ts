import type { Database } from "../../../supabase/types/database.types";

export type ContentType = Database["public"]["Enums"]["content_type"];
export type MetadataStatus = Database["public"]["Enums"]["metadata_status"];

export const CONTENT_TYPES = [
  "article",
  "course",
  "paper",
  "video",
  "podcast",
  "repository",
  "tool",
  "website",
  "social_post",
  "social_article",
  "inspiration",
  "other",
] as const satisfies readonly ContentType[];

export const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  article: "Article",
  course: "Course",
  paper: "Paper",
  video: "Video",
  podcast: "Podcast",
  repository: "Repository",
  tool: "Tool",
  website: "Website",
  social_post: "Post",
  social_article: "Social article",
  inspiration: "Inspiration",
  other: "Link",
};

/** What a capture card needs. Every metadata field may be missing. */
export type ResourceCard = {
  id: string;
  url: string;
  normalizedUrl: string;
  domain: string;
  title: string | null;
  description: string | null;
  siteName: string | null;
  thumbnailUrl: string | null;
  faviconUrl: string | null;
  author: string | null;
  publishedAt: string | null;
  contentType: ContentType;
  estimatedMinutes: number | null;
  metadataStatus: MetadataStatus;
  createdAt: string;
};

export const RESOURCE_CARD_COLUMNS =
  "id, url, normalized_url, domain, title, description, site_name, thumbnail_url, favicon_url, author, published_at, content_type, estimated_minutes, metadata_status, created_at" as const;

/** Row shape shared by `resources` selects and `capture_links` results. */
export type ResourceCardRow = {
  id: string;
  url: string;
  normalized_url: string;
  domain: string;
  title: string | null;
  description: string | null;
  site_name: string | null;
  thumbnail_url: string | null;
  favicon_url: string | null;
  author: string | null;
  published_at: string | null;
  content_type: ContentType;
  estimated_minutes: number | null;
  metadata_status: MetadataStatus;
  created_at: string;
};

export function toResourceCard(row: ResourceCardRow): ResourceCard {
  return {
    id: row.id,
    url: row.url,
    normalizedUrl: row.normalized_url,
    domain: row.domain,
    title: row.title ?? null,
    description: row.description ?? null,
    siteName: row.site_name ?? null,
    thumbnailUrl: row.thumbnail_url ?? null,
    faviconUrl: row.favicon_url ?? null,
    author: row.author ?? null,
    publishedAt: row.published_at ?? null,
    contentType: row.content_type,
    estimatedMinutes: row.estimated_minutes ?? null,
    metadataStatus: row.metadata_status,
    createdAt: row.created_at,
  };
}

export type RejectedLink = { input: string; error: string };

export type CaptureResult =
  | {
      ok: true;
      /** One card per distinct link, in paste order. */
      items: (ResourceCard & { isNew: boolean })[];
      rejected: RejectedLink[];
    }
  | {
      ok: false;
      code: "empty" | "invalid" | "too_many" | "rate_limited" | "unauthenticated" | "failed";
      error: string;
      rejected: RejectedLink[];
    };
