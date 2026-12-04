import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { classifyUrl } from "@/lib/enrichment/classify";

import type { Database } from "../../../supabase/types/database.types";
import {
  RESOURCE_CARD_COLUMNS,
  toResourceCard,
  type CaptureResult,
  type ResourceCard,
  type ResourceCardRow,
} from "./types";
import { resourceEditSchema, type EditResult, type ResourceEdit, type RetryResult } from "./edit";
import { LINK_ERRORS, MAX_LINKS_PER_CAPTURE, parseCaptureInput } from "./url";

/**
 * Capture and card queries. Every function takes a Supabase client that acts
 * as the signed-in user, so RLS applies and the database derives the owner
 * from the session (never from input). The caller is responsible for checking
 * that someone is signed in before calling.
 */
export type UserDb = SupabaseClient<Database>;

/** Generous ceiling for pasted text: 50 maximum-length links plus separators. */
const MAX_INPUT_CHARS = MAX_LINKS_PER_CAPTURE * 2100;

export type CaptureOutcome = CaptureResult & {
  /** Enrichment jobs queued by this capture, for the post-response kick. */
  jobIds: string[];
};

function failure(
  code: Extract<CaptureResult, { ok: false }>["code"],
  error: string,
  rejected: CaptureResult["rejected"] = [],
): CaptureOutcome {
  return { ok: false, code, error, rejected, jobIds: [] };
}

export async function captureLinks(db: UserDb, text: string): Promise<CaptureOutcome> {
  if (text.length > MAX_INPUT_CHARS) return failure("too_many", LINK_ERRORS.tooMany);

  const { items, tooMany } = parseCaptureInput(text);
  const rejected = items.flatMap((item) =>
    item.ok ? [] : [{ input: item.input, error: item.error }],
  );
  const links = items.flatMap((item) => (item.ok ? [item.link] : []));

  if (tooMany) return failure("too_many", LINK_ERRORS.tooMany, rejected);
  if (links.length === 0) {
    return items.length === 0
      ? failure("empty", LINK_ERRORS.empty)
      : failure("invalid", rejected[0]?.error ?? LINK_ERRORS.invalid, rejected);
  }

  const { data, error } = await db.rpc("capture_links", {
    links: links.map((link) => {
      const contentType = classifyUrl(new URL(link.url));
      return {
        url: link.url,
        normalized_url: link.normalizedUrl,
        domain: link.domain,
        ...(contentType ? { content_type: contentType } : {}),
      };
    }),
  });

  if (error) {
    if (error.code === "SC429") return failure("rate_limited", error.message, rejected);
    if (error.code === "42501")
      return failure("unauthenticated", "Sign in to save links.", rejected);
    console.error("capture_links failed", { code: error.code, message: error.message });
    return failure("failed", "Couldn't save right now. Try again in a moment.", rejected);
  }

  const rows = (data ?? []) as (ResourceCardRow & { is_new: boolean; job_id: string | null })[];
  return {
    ok: true,
    items: rows.map((row) => ({ ...toResourceCard(row), isNew: row.is_new })),
    rejected,
    jobIds: rows.flatMap((row) => (row.job_id ? [row.job_id] : [])),
  };
}

const idsSchema = z.array(z.uuid()).min(1).max(MAX_LINKS_PER_CAPTURE);

/** Current cards for the given ids (only the caller's rows are visible). */
export async function getResourceCards(db: UserDb, ids: string[]): Promise<ResourceCard[]> {
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return [];
  const { data, error } = await db
    .from("resources")
    .select(RESOURCE_CARD_COLUMNS)
    .in("id", parsed.data);
  if (error) throw new Error(`Could not load links: ${error.message}`);
  return (data as ResourceCardRow[]).map(toResourceCard);
}

/** The caller's most recently saved links. */
export async function listRecentResources(db: UserDb, limit = 12): Promise<ResourceCard[]> {
  const { data, error } = await db
    .from("resources")
    .select(RESOURCE_CARD_COLUMNS)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(Math.min(Math.max(limit, 1), 50));
  if (error) throw new Error(`Could not load recent links: ${error.message}`);
  return (data as ResourceCardRow[]).map(toResourceCard);
}

/**
 * Manual edits. The database marks each changed field as "manual", so the
 * enrichment worker never overwrites it.
 */
export async function updateResourceMetadata(
  db: UserDb,
  id: string,
  edit: ResourceEdit,
): Promise<EditResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Link not found." };
  const parsed = resourceEditSchema.safeParse(edit);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the highlighted fields." };
  }

  const patch: Database["public"]["Tables"]["resources"]["Update"] = {};
  if (parsed.data.title !== undefined) patch.title = parsed.data.title;
  if (parsed.data.thumbnailUrl !== undefined) patch.thumbnail_url = parsed.data.thumbnailUrl;
  if (parsed.data.contentType !== undefined) patch.content_type = parsed.data.contentType;

  const query =
    Object.keys(patch).length > 0
      ? db.from("resources").update(patch).eq("id", id).select(RESOURCE_CARD_COLUMNS)
      : db.from("resources").select(RESOURCE_CARD_COLUMNS).eq("id", id);
  const { data, error } = await query.maybeSingle();
  if (error) {
    console.error("resource update failed", { code: error.code, message: error.message });
    return { ok: false, error: "Couldn't save your changes. Try again." };
  }
  if (!data) return { ok: false, error: "Link not found." };
  return { ok: true, card: toResourceCard(data as ResourceCardRow) };
}

/** Queue another metadata attempt for one of the caller's links. */
export async function requestEnrichmentRetry(db: UserDb, id: string): Promise<RetryResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Link not found." };
  const { data, error } = await db.rpc("retry_enrichment", { target_resource_id: id });
  if (!error) return { ok: true, jobId: typeof data === "string" ? data : null };
  if (error.code === "SC429" || error.code === "P0002") return { ok: false, error: error.message };
  console.error("retry_enrichment failed", { code: error.code, message: error.message });
  return { ok: false, error: "Couldn't refresh this link. Try again." };
}

export type LibraryCounts = {
  saved: number;
  toExplore: number;
  inProgress: number;
  completed: number;
};

type ResourceStatus = Database["public"]["Enums"]["resource_status"];

/** Headline counts for the dashboard (archived links are left out). */
export async function getLibraryCounts(db: UserDb): Promise<LibraryCounts> {
  async function count(statuses: ResourceStatus[]) {
    const { count: total, error } = await db
      .from("resources")
      .select("id", { count: "exact", head: true })
      .in("status", statuses);
    if (error) throw new Error(`Could not count links: ${error.message}`);
    return total ?? 0;
  }
  const [saved, toExplore, inProgress, completed] = await Promise.all([
    count(["saved", "queued", "in_progress", "completed"]),
    count(["saved", "queued"]),
    count(["in_progress"]),
    count(["completed"]),
  ]);
  return { saved, toExplore, inProgress, completed };
}
