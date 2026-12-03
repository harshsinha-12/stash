import { decodeHtml } from "./decode";
import { extractFromHtml, extractFromUrl, extractWithoutBody } from "./extract";
import { BLOCKING_STATUSES } from "./login-wall";
import { SafeFetchError, type SafeFetchResponse } from "./safe-fetch";
import type { ExtractedMetadata } from "./types";

/**
 * The enrichment worker: claim leased jobs, fetch each page safely, extract
 * metadata, then complete or fail the job. The durable job rows are the source
 * of truth; this can run from the cron route, right after a capture, or from a
 * local drain script, and any number of copies can run at once.
 */

export type ClaimedJob = {
  jobId: string;
  /** Attempt number for this lease; also the fencing token for complete/fail. */
  attempt: number;
  maxAttempts: number;
  userId: string;
  resourceId: string;
  url: string;
};

export type JobState = "queued" | "running" | "succeeded" | "failed" | "cancelled";

export interface EnrichmentStore {
  claim(options: {
    batchSize: number;
    leaseSeconds: number;
    onlyJobIds?: string[];
  }): Promise<ClaimedJob[]>;
  /** Returns false when the lease was lost (another worker owns the job now). */
  complete(job: ClaimedJob, metadata: ExtractedMetadata): Promise<boolean>;
  /** `retryInSeconds` null means permanent. Returns the new state, or null when the lease was lost. */
  fail(job: ClaimedJob, error: string, retryInSeconds: number | null): Promise<JobState | null>;
}

export type Fetcher = (url: string) => Promise<SafeFetchResponse>;

export type WorkerDeps = {
  store: EnrichmentStore;
  fetcher: Fetcher;
  now?: () => number;
  random?: () => number;
  log?: (event: string, details: Record<string, unknown>) => void;
};

export type BatchOptions = {
  /** Jobs per claim. */
  batchSize?: number;
  /** Jobs fetched at the same time. */
  concurrency?: number;
  leaseSeconds?: number;
  /** Stop claiming new batches after this long (ms). In-flight jobs still finish. */
  budgetMs?: number;
  /** Only claim these jobs (the post-capture kick). */
  onlyJobIds?: string[];
};

export type BatchSummary = {
  claimed: number;
  succeeded: number;
  retrying: number;
  failed: number;
  /** Results discarded because another worker took over the lease. */
  lost: number;
};

/** Worst-case time to process one job: the fetch budget plus database writes. */
const JOB_BUDGET_MS = 12_000;

/** Exponential backoff with ±25% jitter: ~30s, 2m, 8m, 32m, capped at 1h. */
export function retryDelaySeconds(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(3_600, 30 * 4 ** Math.max(0, attempt - 1));
  return Math.round(base * (0.75 + random() * 0.5));
}

type Outcome =
  | { kind: "complete"; metadata: ExtractedMetadata }
  | { kind: "retry"; error: string; retryInSeconds: number }
  | { kind: "fail"; error: string };

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "invalid";
  }
}

/** Turns a fetch result into job outcome. Exported for tests. */
export function interpretResponse(
  job: ClaimedJob,
  response: SafeFetchResponse,
  random: () => number = Math.random,
): Outcome {
  const { status } = response;

  if ((status >= 200 && status < 300) || BLOCKING_STATUSES.has(status)) {
    const metadata = response.body
      ? extractFromHtml({
          html: decodeHtml(response.body, response.charset),
          requestedUrl: job.url,
          finalUrl: response.url,
          status,
          mime: response.mime,
        })
      : BLOCKING_STATUSES.has(status)
        ? { ...extractFromUrl(job.url), blocked: true }
        : extractWithoutBody({
            requestedUrl: job.url,
            finalUrl: response.url,
            mime: response.mime,
          });
    return { kind: "complete", metadata };
  }

  if (status === 408 || status === 425 || status === 429 || status >= 500) {
    const hinted = response.retryAfterSeconds;
    return {
      kind: "retry",
      error: `HTTP ${status}`,
      retryInSeconds:
        hinted !== null
          ? Math.min(3_600, Math.max(30, hinted))
          : retryDelaySeconds(job.attempt, random),
    };
  }

  return { kind: "fail", error: `HTTP ${status}` };
}

async function processJob(
  job: ClaimedJob,
  deps: Required<WorkerDeps>,
): Promise<keyof Omit<BatchSummary, "claimed">> {
  let outcome: Outcome;
  try {
    outcome = interpretResponse(job, await deps.fetcher(job.url), deps.random);
  } catch (error) {
    if (error instanceof SafeFetchError) {
      outcome = error.transient
        ? {
            kind: "retry",
            error: error.message,
            retryInSeconds: retryDelaySeconds(job.attempt, deps.random),
          }
        : { kind: "fail", error: error.message };
    } else {
      deps.log("enrichment.unexpected_error", { host: hostOf(job.url), error: String(error) });
      outcome = {
        kind: "retry",
        error: "Unexpected error while reading the page.",
        retryInSeconds: retryDelaySeconds(job.attempt, deps.random),
      };
    }
  }

  const host = hostOf(job.url);
  if (outcome.kind === "complete") {
    const ok = await deps.store.complete(job, outcome.metadata);
    deps.log("enrichment.completed", {
      host,
      status: outcome.metadata.status,
      blocked: outcome.metadata.blocked,
      lost: !ok,
    });
    return ok ? "succeeded" : "lost";
  }

  const retryIn = outcome.kind === "retry" ? outcome.retryInSeconds : null;
  const state = await deps.store.fail(job, outcome.error, retryIn);
  deps.log("enrichment.failed", { host, error: outcome.error, state, attempt: job.attempt });
  if (state === null) return "lost";
  return state === "queued" ? "retrying" : "failed";
}

async function runPool<T>(items: T[], concurrency: number, task: (item: T) => Promise<void>) {
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++] as T;
      await task(item);
    }
  });
  await Promise.all(workers);
}

/**
 * Claims and processes jobs until none are due or the time budget runs out.
 * A failure in one job never affects the others; if a database write fails,
 * the job's lease simply expires and another run picks it up.
 */
export async function runEnrichmentBatch(
  deps: WorkerDeps,
  options: BatchOptions = {},
): Promise<BatchSummary> {
  const resolved: Required<WorkerDeps> = {
    store: deps.store,
    fetcher: deps.fetcher,
    now: deps.now ?? Date.now,
    random: deps.random ?? Math.random,
    log:
      deps.log ??
      ((event, details) => {
        console.info(event, details);
      }),
  };
  const batchSize = Math.min(Math.max(options.batchSize ?? 8, 1), 50);
  const concurrency = Math.min(Math.max(options.concurrency ?? 4, 1), 10);
  const leaseSeconds = options.leaseSeconds ?? 120;
  const budgetMs = options.budgetMs ?? 25_000;
  const started = resolved.now();
  const summary: BatchSummary = { claimed: 0, succeeded: 0, retrying: 0, failed: 0, lost: 0 };

  for (;;) {
    // Only claim what can finish inside the remaining budget, even if every fetch is slow.
    const roundsLeft = Math.floor((budgetMs - (resolved.now() - started)) / JOB_BUDGET_MS);
    const size = Math.min(batchSize, roundsLeft * concurrency);
    if (size < 1) break;

    const jobs = await resolved.store.claim({
      batchSize: size,
      leaseSeconds,
      onlyJobIds: options.onlyJobIds,
    });
    if (jobs.length === 0) break;
    summary.claimed += jobs.length;

    await runPool(jobs, concurrency, async (job) => {
      try {
        summary[await processJob(job, resolved)] += 1;
      } catch (error) {
        // Database write failed: the lease expires and the job is retried later.
        summary.lost += 1;
        resolved.log("enrichment.store_error", { host: hostOf(job.url), error: String(error) });
      }
    });

    if (jobs.length < size) break;
  }

  return summary;
}
