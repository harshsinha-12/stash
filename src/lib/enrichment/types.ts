import type { ContentType, MetadataStatus } from "@/lib/capture/types";

/** Where a metadata value came from (matches the resources.metadata_provenance check). */
export type FieldSource = "og" | "twitter_card" | "json_ld" | "html" | "api" | "url";

export type MetadataFields = {
  title: string;
  description: string;
  site_name: string;
  thumbnail_url: string;
  favicon_url: string;
  author: string;
  published_at: string;
  content_type: ContentType;
  estimated_minutes: number;
};

export type MetadataField = keyof MetadataFields;

/** Text fields that are tidied for display; the page's own wording is kept too. */
export type OriginalField = "title" | "description" | "site_name";

export type ExtractedMetadata = {
  fields: Partial<MetadataFields>;
  provenance: Partial<Record<MetadataField, FieldSource>>;
  /** The page's text before tidying, for fields where tidying changed it. */
  originals: Partial<Record<OriginalField, string>>;
  /** ready: has a real title; partial: usable but limited (no title, login wall, non-HTML). */
  status: Extract<MetadataStatus, "ready" | "partial">;
  /** The page was a sign-in wall, bot check or generic shell; its text was discarded. */
  blocked: boolean;
};

/** Text limits mirror the resources table constraints. */
export const FIELD_LIMITS = {
  title: 500,
  description: 5000,
  site_name: 200,
  author: 300,
} as const;
