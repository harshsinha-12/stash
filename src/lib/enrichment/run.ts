import "server-only";

import { hasServiceRoleEnv } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";

import { createEnrichmentFetcher } from "./fetch-config";
import { createSupabaseEnrichmentStore } from "./supabase-store";
import { runEnrichmentBatch, type BatchOptions, type BatchSummary } from "./worker";

/** Runs the worker against the real database with the SSRF-safe fetcher. */
export function runEnrichment(options: BatchOptions = {}): Promise<BatchSummary> {
  return runEnrichmentBatch(
    {
      store: createSupabaseEnrichmentStore(createAdminClient()),
      fetcher: createEnrichmentFetcher(),
    },
    options,
  );
}

/**
 * Best-effort processing of jobs a request just created, meant for Next.js
 * `after()`. If it fails or the instance stops, the cron schedule picks the
 * jobs up; the durable rows are the source of truth.
 */
export async function kickEnrichment(jobIds: string[]): Promise<void> {
  if (jobIds.length === 0) return;
  if (!hasServiceRoleEnv()) return; // the scheduled worker picks these up later
  try {
    await runEnrichment({ onlyJobIds: jobIds.slice(0, 50), batchSize: 8, budgetMs: 25_000 });
  } catch (error) {
    console.error("enrichment.kick_failed", { error: String(error) });
  }
}
