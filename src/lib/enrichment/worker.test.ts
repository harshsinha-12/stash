// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { getEnrichmentTestHosts } from "@/lib/env/server";

import { verifyCronRequest } from "./cron-auth";
import { enrichmentFetchOptions, parseTestHosts } from "./fetch-config";
import { SafeFetchError, type SafeFetchResponse } from "./safe-fetch";
import type { ExtractedMetadata, MetadataField } from "./types";
import {
  interpretResponse,
  retryDelaySeconds,
  runEnrichmentBatch,
  type ClaimedJob,
  type EnrichmentStore,
  type JobState,
} from "./worker";

/**
 * In-memory store with the database's contract: leases fence stale workers by
 * attempt number, failures back off until max attempts, and fields marked
 * "manual" are never overwritten by enrichment.
 */
class MemoryStore implements EnrichmentStore {
  now = 0;
  jobs = new Map<
    string,
    {
      job: ClaimedJob;
      state: JobState;
      nextRunAt: number;
      leaseUntil: number | null;
      lastError: string | null;
    }
  >();
  resources = new Map<
    string,
    { fields: Record<string, unknown>; provenance: Record<string, string>; status: string }
  >();

  add(id: string, url: string, manual: Partial<Record<MetadataField, unknown>> = {}) {
    this.jobs.set(id, {
      job: { jobId: id, attempt: 0, maxAttempts: 3, userId: "u", resourceId: `r-${id}`, url },
      state: "queued",
      nextRunAt: 0,
      leaseUntil: null,
      lastError: null,
    });
    this.resources.set(`r-${id}`, {
      fields: { ...manual },
      provenance: Object.fromEntries(Object.keys(manual).map((key) => [key, "manual"])),
      status: "pending",
    });
  }

  async claim({
    batchSize,
    leaseSeconds,
    onlyJobIds,
  }: {
    batchSize: number;
    leaseSeconds: number;
    onlyJobIds?: string[];
  }) {
    const due = [...this.jobs.values()].filter(
      (row) =>
        (!onlyJobIds || onlyJobIds.includes(row.job.jobId)) &&
        row.job.attempt < row.job.maxAttempts &&
        ((row.state === "queued" && row.nextRunAt <= this.now) ||
          (row.state === "running" && (row.leaseUntil ?? 0) < this.now)),
    );
    return due.slice(0, batchSize).map((row) => {
      row.state = "running";
      row.leaseUntil = this.now + leaseSeconds * 1000;
      row.job = { ...row.job, attempt: row.job.attempt + 1 };
      return { ...row.job };
    });
  }

  private owned(job: ClaimedJob) {
    const row = this.jobs.get(job.jobId);
    return row && row.state === "running" && row.job.attempt === job.attempt ? row : null;
  }

  async complete(job: ClaimedJob, metadata: ExtractedMetadata) {
    const row = this.owned(job);
    if (!row) return false;
    row.state = "succeeded";
    row.leaseUntil = null;
    const resource = this.resources.get(job.resourceId);
    if (resource) {
      for (const [key, value] of Object.entries(metadata.fields)) {
        if (resource.provenance[key] === "manual" || value === null || value === undefined)
          continue;
        resource.fields[key] = value;
        resource.provenance[key] = metadata.provenance[key as MetadataField] ?? "html";
      }
      resource.status = metadata.status;
    }
    return true;
  }

  async fail(job: ClaimedJob, error: string, retryInSeconds: number | null) {
    const row = this.owned(job);
    if (!row) return null;
    const final = retryInSeconds === null || row.job.attempt >= row.job.maxAttempts;
    row.state = final ? "failed" : "queued";
    row.leaseUntil = null;
    row.lastError = error;
    if (!final) row.nextRunAt = this.now + (retryInSeconds ?? 0) * 1000;
    const resource = this.resources.get(job.resourceId);
    if (final && resource?.status === "pending") resource.status = "failed";
    return row.state;
  }
}

function html(status: number, body: string, url = "https://site.example/post"): SafeFetchResponse {
  return {
    url,
    status,
    mime: "text/html",
    charset: "utf-8",
    body: Buffer.from(body),
    truncated: false,
    redirects: [],
    address: "93.184.215.14",
    retryAfterSeconds: null,
    contentDisposition: null,
  };
}

const PAGE = `<html><head><meta property="og:title" content="A good title"><meta property="og:description" content="Description"><meta property="og:image" content="https://cdn.site.example/a.png"></head></html>`;

const quiet = { log: () => {}, random: () => 0.5 };

describe("retryDelaySeconds", () => {
  it("backs off exponentially with jitter and a one hour cap", () => {
    expect(retryDelaySeconds(1, () => 0.5)).toBe(30);
    expect(retryDelaySeconds(2, () => 0.5)).toBe(120);
    expect(retryDelaySeconds(3, () => 0.5)).toBe(480);
    expect(retryDelaySeconds(9, () => 0.5)).toBe(3600);
    expect(retryDelaySeconds(1, () => 0)).toBe(23);
    expect(retryDelaySeconds(1, () => 1)).toBe(38);
  });
});

describe("interpretResponse", () => {
  const job: ClaimedJob = {
    jobId: "j",
    attempt: 2,
    maxAttempts: 5,
    userId: "u",
    resourceId: "r",
    url: "https://site.example/post",
  };

  it("completes successful pages with extracted metadata", () => {
    const outcome = interpretResponse(job, html(200, PAGE), () => 0.5);
    expect(outcome).toMatchObject({
      kind: "complete",
      metadata: { status: "ready", fields: { title: "A good title" } },
    });
  });

  it("retries rate limits and server errors, honoring Retry-After within bounds", () => {
    expect(interpretResponse(job, html(503, ""), () => 0.5)).toEqual({
      kind: "retry",
      error: "HTTP 503",
      retryInSeconds: 120,
    });
    expect(
      interpretResponse(job, { ...html(429, ""), retryAfterSeconds: 5 }, () => 0.5),
    ).toMatchObject({ retryInSeconds: 30 });
    expect(
      interpretResponse(job, { ...html(429, ""), retryAfterSeconds: 99_999 }, () => 0.5),
    ).toMatchObject({ retryInSeconds: 3600 });
  });

  it("fails permanently on missing pages", () => {
    expect(interpretResponse(job, html(404, "<title>Not found</title>"))).toEqual({
      kind: "fail",
      error: "HTTP 404",
    });
    expect(interpretResponse(job, html(410, ""))).toEqual({ kind: "fail", error: "HTTP 410" });
  });

  it("keeps a partial card for blocked responses without storing their text", () => {
    const outcome = interpretResponse(
      job,
      html(403, '<title>Members only</title><meta property="og:title" content="Members only">'),
    );
    expect(outcome).toMatchObject({
      kind: "complete",
      metadata: { status: "partial", blocked: true },
    });
    expect(outcome.kind === "complete" && outcome.metadata.fields.title).toBeFalsy();
  });
});

describe("runEnrichmentBatch", () => {
  it("enriches due jobs and reports a summary", async () => {
    const store = new MemoryStore();
    store.add("a", "https://site.example/a");
    store.add("b", "https://site.example/b");
    const fetcher = vi.fn(async (url: string) => html(200, PAGE, url));

    const summary = await runEnrichmentBatch({ store, fetcher, ...quiet });
    expect(summary).toEqual({ claimed: 2, succeeded: 2, retrying: 0, failed: 0, lost: 0 });
    expect(store.resources.get("r-a")).toMatchObject({
      status: "ready",
      fields: { title: "A good title" },
    });
  });

  it("retries transient errors with backoff, then succeeds on a later run", async () => {
    const store = new MemoryStore();
    store.add("a", "https://site.example/a");
    let calls = 0;
    const fetcher = async (url: string) => {
      calls += 1;
      if (calls === 1)
        throw new SafeFetchError("timeout", "The site took too long to respond.", true);
      return html(200, PAGE, url);
    };

    expect(await runEnrichmentBatch({ store, fetcher, ...quiet })).toMatchObject({
      claimed: 1,
      retrying: 1,
    });
    expect(store.jobs.get("a")).toMatchObject({
      state: "queued",
      nextRunAt: 30_000,
      lastError: "The site took too long to respond.",
    });

    // Not due yet: nothing happens.
    store.now = 10_000;
    expect(await runEnrichmentBatch({ store, fetcher, ...quiet })).toMatchObject({ claimed: 0 });

    store.now = 31_000;
    expect(await runEnrichmentBatch({ store, fetcher, ...quiet })).toMatchObject({
      claimed: 1,
      succeeded: 1,
    });
    expect(store.jobs.get("a")?.job.attempt).toBe(2);
  });

  it("stops retrying after the last attempt and keeps the URL card", async () => {
    const store = new MemoryStore();
    store.add("a", "https://site.example/a");
    const fetcher = async () => html(502, "");
    for (let run = 0; run < 3; run++) {
      await runEnrichmentBatch({ store, fetcher, ...quiet });
      store.now += 3_600_000;
    }
    expect(store.jobs.get("a")).toMatchObject({ state: "failed" });
    expect(store.resources.get("r-a")?.status).toBe("failed");
    expect(await runEnrichmentBatch({ store, fetcher, ...quiet })).toMatchObject({ claimed: 0 });
  });

  it("never retries addresses the SSRF guard blocked", async () => {
    const store = new MemoryStore();
    store.add("a", "https://internal.example/a");
    const fetcher = async () => {
      throw new SafeFetchError(
        "blocked",
        "The site resolves to an address that is not on the public internet.",
        false,
      );
    };
    expect(await runEnrichmentBatch({ store, fetcher, ...quiet })).toMatchObject({
      failed: 1,
      retrying: 0,
    });
    expect(store.jobs.get("a")?.state).toBe("failed");
  });

  it("preserves manual edits when enrichment finishes", async () => {
    const store = new MemoryStore();
    store.add("a", "https://site.example/a", { title: "My title", thumbnail_url: null });
    await runEnrichmentBatch({ store, fetcher: async (url) => html(200, PAGE, url), ...quiet });
    expect(store.resources.get("r-a")).toMatchObject({
      fields: { title: "My title", thumbnail_url: null, description: "Description" },
      provenance: { title: "manual", thumbnail_url: "manual", description: "og" },
    });
  });

  it("is idempotent when a lease is lost: stale results are discarded, not double-applied", async () => {
    const store = new MemoryStore();
    store.add("a", "https://site.example/a");
    const fetcher = async (url: string) => {
      // While this worker fetches, its lease expires and another worker reclaims the job.
      store.now += 200_000;
      await store.claim({ batchSize: 1, leaseSeconds: 120 });
      return html(200, PAGE, url);
    };
    expect(await runEnrichmentBatch({ store, fetcher, ...quiet })).toMatchObject({
      claimed: 1,
      lost: 1,
      succeeded: 0,
    });
    expect(store.resources.get("r-a")?.status).toBe("pending");
    expect(store.jobs.get("a")).toMatchObject({ state: "running", job: { attempt: 2 } });
  });

  it("isolates failures: a store error on one job does not stop the batch", async () => {
    const store = new MemoryStore();
    store.add("a", "https://site.example/a");
    store.add("b", "https://site.example/b");
    const original = store.complete.bind(store);
    store.complete = async (job, metadata) => {
      if (job.jobId === "a") throw new Error("connection reset");
      return original(job, metadata);
    };
    expect(
      await runEnrichmentBatch({ store, fetcher: async (url) => html(200, PAGE, url), ...quiet }),
    ).toEqual({
      claimed: 2,
      succeeded: 1,
      retrying: 0,
      failed: 0,
      lost: 1,
    });
  });

  it("only claims the jobs it was asked to (post-capture kick)", async () => {
    const store = new MemoryStore();
    store.add("a", "https://site.example/a");
    store.add("b", "https://site.example/b");
    const summary = await runEnrichmentBatch(
      { store, fetcher: async (url) => html(200, PAGE, url), ...quiet },
      { onlyJobIds: ["b"] },
    );
    expect(summary.claimed).toBe(1);
    expect(store.jobs.get("a")?.state).toBe("queued");
  });

  it("does not claim more than the time budget can finish", async () => {
    const store = new MemoryStore();
    for (const id of ["a", "b", "c", "d", "e", "f"]) store.add(id, `https://site.example/${id}`);
    let clock = 0;
    const slowFetcher = async (url: string) => {
      clock += 6_000; // every fetch takes six seconds
      return html(200, PAGE, url);
    };
    const summary = await runEnrichmentBatch(
      { store, fetcher: slowFetcher, now: () => clock, ...quiet },
      { budgetMs: 13_000, concurrency: 2, batchSize: 8 },
    );
    expect(summary.claimed).toBe(2);
    expect(
      await runEnrichmentBatch(
        { store, fetcher: slowFetcher, now: () => clock, ...quiet },
        { budgetMs: 5_000 },
      ),
    ).toMatchObject({ claimed: 0 });
  });
});

describe("verifyCronRequest", () => {
  const secret = "s".repeat(64);
  const headers = (value?: string) => new Headers(value ? { authorization: value } : {});

  it("accepts the exact bearer secret", () => {
    expect(verifyCronRequest(headers(`Bearer ${secret}`), secret)).toBe("ok");
  });

  it.each([undefined, "", `Bearer ${secret}x`, `Basic ${secret}`, `Bearer`, secret])(
    "rejects %j",
    (value) => {
      expect(verifyCronRequest(headers(value), secret)).toBe("unauthorized");
    },
  );

  it("refuses to run without a strong secret", () => {
    expect(verifyCronRequest(headers("Bearer short"), "short")).toBe("not_configured");
    expect(verifyCronRequest(headers("Bearer x"), undefined)).toBe("not_configured");
  });
});

describe("ENRICHMENT_TEST_HOSTS", () => {
  it("only accepts .test names with a port, and never on Vercel", () => {
    expect([...parseTestHosts("fixtures.test:8080, Blocked.TEST:8443")]).toEqual([
      ["fixtures.test", "8080"],
      ["blocked.test", "8443"],
    ]);
    expect(parseTestHosts("example.com:8080,localhost:3000,fixtures.test").size).toBe(0);
  });

  it("is read through the env module, which ignores it on Vercel", () => {
    vi.stubEnv("ENRICHMENT_TEST_HOSTS", " fixtures.test:8080 ");
    expect(getEnrichmentTestHosts()).toBe("fixtures.test:8080");
    vi.stubEnv("VERCEL", "1");
    expect(getEnrichmentTestHosts()).toBeUndefined();
    vi.unstubAllEnvs();
  });

  it("allows loopback only for the listed host and port", () => {
    const options = enrichmentFetchOptions("fixtures.test:8080");
    expect(options.isAllowedAddress?.("127.0.0.1", "fixtures.test")).toBe(true);
    expect(options.isAllowedAddress?.("127.0.0.1", "other.test")).toBe(false);
    expect(options.isAllowedAddress?.("10.0.0.1", "fixtures.test")).toBe(false);
    expect(options.isAllowedPort?.("8080", "fixtures.test")).toBe(true);
    expect(options.isAllowedPort?.("9999", "fixtures.test")).toBe(false);
    expect(enrichmentFetchOptions(undefined)).toEqual({});
  });
});
