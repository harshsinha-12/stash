# Capture and metadata enrichment

How a pasted link becomes a card, and how its details are filled in. Stage 2 of
[ROADMAP.md](ROADMAP.md); the design principles are in
[ARCHITECTURE.md](ARCHITECTURE.md#metadata-pipeline).

```text
paste ─▶ parse + normalize (browser and server) ─▶ capture_links RPC (RLS, one transaction)
                                                    ├─ resource row (URL-only card, pending)
                                                    └─ enrichment job (queued)
                                                          │
             after() kick · Supabase Cron · npm run jobs:drain
                                                          ▼
          claim (lease) ─▶ safeFetch ─▶ extract ─▶ complete / fail (fenced by attempt)
                                                          │
                     card polls GET /api/resources?ids=… until it leaves "pending"
```

## Capture

- **Parsing** (`src/lib/capture/url.ts`, shared by browser and server): one link
  or a pasted list. HTTP and HTTPS only; no embedded credentials; ports 80, 443,
  8080 and 8443 only; IP literals in private ranges and internal-looking names
  (`localhost`, `*.internal`, single-label hosts, metadata endpoints…) are
  refused. At most 50 links per save.
- **Normalization** is conservative: lowercase scheme and host, default port and
  fragment removed (except `#!` / `#/` app routes), tracking parameters removed
  (`utm_*`, `fbclid`, `gclid`, `mc_eid`, `si` on YouTube, `s`/`t` on X, `trk` on
  LinkedIn…), every other query parameter kept as-is. The original URL is stored
  too; the card links to it.
- **`public.capture_links(links jsonb)`** runs as the caller (SECURITY INVOKER,
  RLS on). The owner is always `auth.uid()`. For each distinct normalized URL it
  returns the existing card or inserts a URL-only card plus an enrichment job in
  the same transaction. Per-user limits: 100 new links per 10 minutes and 1,000
  per day (SQLSTATE `SC429`), serialized per user with an advisory lock.
- A content type guessed from the URL (GitHub repo, arXiv paper, YouTube video…)
  is stored with `url` provenance, so the card has a type immediately.

## Enrichment worker

- **Jobs** (`public.enrichment_jobs`): `queued → running → succeeded | failed`.
  `claim_enrichment_jobs` takes due jobs with `FOR UPDATE SKIP LOCKED`, sets a
  lease (`lease_until`), counts the attempt and returns at most 50. Expired leases
  are reclaimed; jobs whose last lease expired are failed.
- **Fencing**: `complete_enrichment_job` and `fail_enrichment_job` take the
  attempt number from the claim. A worker that lost its lease cannot write.
- **Retries**: timeouts, network errors, 408/425/429 and 5xx are transient and
  retried with exponential backoff (30 s, 2 min, 8 min…, max 1 h, jittered;
  `Retry-After` honoured). 4xx and unreadable pages fail permanently. A failed
  job never removes the card: it stays as a URL-only card with a Retry button.
- **Statuses** on the card (`metadata_status`): `pending`, `ready`, `partial`
  (something missing, e.g. a login wall) and `failed`.
- **Manual edits win.** A trigger marks any metadata field a signed-in person
  changes as `manual` in `metadata_provenance`; the worker skips those fields,
  including ones the person cleared.
- The worker functions are executable by `service_role` only.
- **Limits on queued work** hold however a job is created (RPC or a direct API
  insert): a trigger on `enrichment_jobs` allows at most 5 jobs per link per
  hour and 200 per person per 10 minutes / 2,000 per day (SQLSTATE `SC429`).
  The per-person windows count an append-only ledger (`private.enrichment_job_ledger`),
  so deleting links, which cascades to their jobs, does not reset them.
  The guarantees, each covered by pgTAP:
  - Signed-in users can only `select` jobs and `insert (user_id, resource_id)`.
    They cannot update or delete a job, so they cannot re-queue work, reset
    `attempts`, `next_run_at` or the lease, or delete and re-insert around the
    per-link window.
  - Nothing creates a job from a link insert. The only job inserts are in
    `capture_links` and `retry_enrichment`, so a link inserted directly has no
    job, and the worker claims jobs only, never bare links.
  - Whatever a link's URL, `safeFetch` applies the same scheme, port, host and
    public-address checks on every request and redirect.

### Fetching safely (`src/lib/enrichment/safe-fetch.ts`)

- DNS is resolved at connection time for the first request and every redirect;
  every returned address must be public (no loopback, private, link-local, CGNAT,
  multicast, reserved, documentation, IPv4-mapped IPv6, NAT64 or 6to4 ranges, no
  metadata endpoints), and the socket connects to the address that was checked,
  so DNS rebinding cannot switch it afterwards.
- At most 5 redirects, 10 s in total, 1.5 MB of (decompressed) body; only HTML is
  read. A generic user agent; no cookies.

### Extraction (`src/lib/enrichment/extract.ts`)

Open Graph first, then Twitter Cards, JSON-LD and plain HTML (`<title>`, meta
description, `rel=icon`), then the domain and `/favicon.ico`. Login walls (status
401/403/999, sign-in pages, LinkedIn/X auth walls, bot challenges) leave the
fields blank instead of saving "Sign in to LinkedIn" as a title. Text is stripped
of markup and control characters and length-capped; only `http(s)` image URLs on
public hosts are kept. Page scripts are never executed. Each field records where
it came from (`og`, `twitter_card`, `json_ld`, `html`, `url`).

Text is then tidied for display (`src/lib/enrichment/tidy.ts`): well-known
platforms get their short name ("X (formerly Twitter)" → "X"), a title loses the
site's own name at its start or end ("GitHub - supabase/supabase: …" →
"supabase/supabase: …", hyphen, en and em dashes, `|`, `·` and `:` as separators), and a description
loses shortened or tracking links (t.co, bit.ly, lnkd.in…) with the emoji and
ellipses around them, then is cut on a word boundary. When tidying changes a
title, description or site name, the page's own wording is kept in
`resources.metadata_original`, next to its source in `metadata_provenance`. Only
the worker writes that column, and manually edited fields are never touched.

## What runs the worker

| Trigger | When | Notes |
| --- | --- | --- |
| `after()` kick | right after a save | Processes only the jobs that save created. Best effort. |
| Supabase Cron | every minute | `pg_cron` + `pg_net` POST to `/api/jobs/enrichment`. |
| `npm run jobs:drain` | local development | Calls the same route until the queue is empty (`-- --watch` to keep going). |

`/api/jobs/enrichment` requires `Authorization: Bearer $CRON_SECRET` (constant-time
check; secrets shorter than 32 characters count as unset) and processes up to
~25 s of work per call. The proxy treats `/api/jobs/*` as public (no sign-in
redirect) because these callers have no session; the bearer check is the gate.

### Turning on the schedule (hosted project)

The cron migration is safe everywhere: without `pg_cron`/`pg_net` it does nothing,
and the job itself does nothing until both Vault secrets exist.

1. Set `CRON_SECRET` (e.g. `openssl rand -hex 32`) in the app's environment.
2. In the Supabase SQL editor, store the site URL and the same secret in Vault:

   ```sql
   select vault.create_secret('https://<your-site>', 'stash_site_url');
   select vault.create_secret('<CRON_SECRET value>', 'stash_cron_secret');
   ```

   To rotate later, use `vault.update_secret(<id>, '<new value>')`.

3. Check it: `select * from cron.job where jobname = 'stash-enrichment-worker';`
   and, after a minute, `select status_code, created from net._http_response order by created desc limit 5;`.

The kick only calls HTTPS sites (plain HTTP is allowed for `localhost` and
`host.docker.internal` during development) and skips the request when no job is due.

> **Note:** `pg_net` keeps request headers, including the bearer token, in
> `net.http_request_queue` until the request is sent, and responses in
> `net._http_response` for a few hours. Both tables are only readable by the
> database owner roles, the same trust boundary as Vault. Rotate `CRON_SECRET` in
> both places if you suspect it leaked.

## Local development

- Run the app with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` from your local stack (`npx
  supabase status -o env`). Saves are enriched by the `after()` kick; anything
  left over is picked up with `npm run jobs:drain`.
- `ENRICHMENT_TEST_HOSTS=fixtures.test:8080` (test only, ignored on Vercel) lets
  the fetcher reach the E2E fixture site (`node e2e/fixtures/server.mjs`) on
  127.0.0.1. Only reserved `.test` names are accepted.
- `SUPABASE_INTEGRATION_TESTS=1 npx vitest run src/lib/enrichment/pipeline.integration.test.ts`
  runs the whole pipeline against a local stack (it refuses non-local URLs).

## Not yet

- No oEmbed or platform API adapters (X, LinkedIn, YouTube): public Open Graph
  only, by design for this stage.
- Card images load directly from the publisher (no referrer, lazy). Proxying or
  caching images through the same SSRF guard is a later stage.
