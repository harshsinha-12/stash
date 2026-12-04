import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, Json } from "../../../supabase/types/database.types";
import type { ClaimedJob, EnrichmentStore, JobState } from "./worker";

/**
 * EnrichmentStore over the worker RPCs. Needs a service-role client: the
 * functions are not executable by signed-in users or anonymous visitors.
 */
export function createSupabaseEnrichmentStore(db: SupabaseClient<Database>): EnrichmentStore {
  return {
    async claim({ batchSize, leaseSeconds, onlyJobIds }) {
      const { data, error } = await db.rpc("claim_enrichment_jobs", {
        batch_size: batchSize,
        lease_seconds: leaseSeconds,
        ...(onlyJobIds ? { only_job_ids: onlyJobIds } : {}),
      });
      if (error) throw new Error(`claim_enrichment_jobs: ${error.code} ${error.message}`);
      return (data ?? []).map((row): ClaimedJob => ({
        jobId: row.job_id,
        attempt: row.attempt,
        maxAttempts: row.max_attempts,
        userId: row.user_id,
        resourceId: row.resource_id,
        url: row.url,
      }));
    },

    async complete(job, metadata) {
      const { data, error } = await db.rpc("complete_enrichment_job", {
        job_id: job.jobId,
        attempt: job.attempt,
        fields: metadata.fields as Json,
        provenance: metadata.provenance as Json,
        status: metadata.status,
        originals: metadata.originals as Json,
      });
      if (error) throw new Error(`complete_enrichment_job: ${error.code} ${error.message}`);
      return data === true;
    },

    async fail(job, message, retryInSeconds) {
      const { data, error } = await db.rpc("fail_enrichment_job", {
        job_id: job.jobId,
        attempt: job.attempt,
        error: message,
        ...(retryInSeconds === null ? {} : { retry_in_seconds: retryInSeconds }),
      });
      if (error) throw new Error(`fail_enrichment_job: ${error.code} ${error.message}`);
      return (data as JobState | null) ?? null;
    },
  };
}
