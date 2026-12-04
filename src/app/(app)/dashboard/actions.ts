"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

import type { EditResult, ResourceEdit, RetryResult } from "@/lib/capture/edit";
import {
  captureLinks,
  requestEnrichmentRetry,
  updateResourceMetadata,
} from "@/lib/capture/service";
import type { CaptureResult } from "@/lib/capture/types";
import { LOGIN_PATH } from "@/lib/auth/routes";
import { getCurrentUser } from "@/lib/auth/session";
import { kickEnrichment } from "@/lib/enrichment/run";
import { createClient } from "@/lib/supabase/server";

/**
 * Capture actions. Each one verifies the session, then talks to the database
 * as that user (RLS on): the owner of every row comes from the session, never
 * from input. Metadata is fetched after the response is sent; the scheduled
 * worker is the safety net if that's cut short.
 */

async function userClient() {
  const user = await getCurrentUser();
  if (!user) redirect(`${LOGIN_PATH}?error=session_expired`);
  return createClient();
}

export async function captureAction(text: unknown): Promise<CaptureResult> {
  if (typeof text !== "string") {
    return { ok: false, code: "invalid", error: "Paste a link to save it.", rejected: [] };
  }
  const supabase = await userClient();
  const { jobIds, ...result } = await captureLinks(supabase, text);
  if (jobIds.length > 0) {
    after(() => kickEnrichment(jobIds));
    revalidatePath("/dashboard"); // refreshes the library counts
  }
  return result;
}

export async function retryEnrichmentAction(id: unknown): Promise<RetryResult> {
  if (typeof id !== "string") return { ok: false, error: "Link not found." };
  const supabase = await userClient();
  const result = await requestEnrichmentRetry(supabase, id);
  if (result.ok && result.jobId) {
    const jobId = result.jobId;
    after(() => kickEnrichment([jobId]));
  }
  return result;
}

export async function updateResourceAction(id: unknown, edit: unknown): Promise<EditResult> {
  if (typeof id !== "string" || typeof edit !== "object" || edit === null) {
    return { ok: false, error: "Link not found." };
  }
  const supabase = await userClient();
  // Shape is validated (strictly) inside updateResourceMetadata.
  return updateResourceMetadata(supabase, id, edit as ResourceEdit);
}
