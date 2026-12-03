# Architecture

## Stack
Next.js App Router, TypeScript, Tailwind CSS, shadcn/Radix primitives, Motion, Lucide, optional Zustand, Zod. Supabase PostgreSQL/Auth/Storage, generated database types, PostgreSQL full-text search and pgvector later. Cheerio for HTML metadata, Supabase Cron and durable jobs, Resend for email, Recharts, Vercel, Vitest/Playwright/GitHub Actions. AI optional (OpenAI/Gemini), provider-neutral STT/TTS later. Use server-side verified identity, cookie-aware Supabase clients, Google/GitHub/email authentication. Keep secrets server-only.

![Architecture](assets/architecture.svg)

```mermaid
flowchart TD
 A[Paste URL] --> B[Validate and normalize]
 B --> C{Already saved?}
 C -->|Yes| D[Return existing item]
 C -->|No| E[Insert resource and job atomically]
 E --> F[Return immediately]
 E --> G[Bounded enrichment worker]
 G --> H[Open Graph first for every URL]
 H --> I[Fallback metadata when needed]
 I --> J[Classify and suggest tags]
 J --> K[Update card]
 G -->|Failure| L[Retry or keep URL-only card]
```

## Data model
All private tables enforce ownership and foreign key consistency. UUID primary keys, timestamptz timestamps, indexed owner/status and lookup columns. Apply migrations and generate types.

| Table | Fields / purpose |
| --- | --- |
| profiles | user_id, username unique, avatar, bio, profile_visibility, timezone |
| resources | id, user_id, url, normalized_url, domain, title, description, thumbnail_url, favicon_url, author, published_at, content_type, status, favorite, progress 0–100, estimated_minutes, priority, open_count, metadata_status, last_opened_at, completed_at, created_at, updated_at |
| collections | id, user_id, slug, name, description, color, icon, cover, visibility, unique owner/slug |
| collection_resources | collection_id, resource_id, user_id, position |
| tags / resource_tags | user-owned tag definitions and joins |
| notes | user_id, resource_id, body |
| course_modules | user_id, resource_id, title, position, completed_at |
| reminders | user_id, resource_id, due_at, state |
| activity_events | user_id, resource_id, event_type, occurred_at |
| enrichment_jobs | resource_id, user_id, state, attempts, next_run_at, lease_until, last_error |
| notification_preferences | user_id, digest cadence, reminder opt-in |
| published_profiles / published_collections / published_items | sanitized public projection, explicitly chosen fields only; profiles stay owner-only, so the public profile card is projected too |
| share_tokens | hashed random token, collection id, expiry/revocation |
| collection_followers / user_followers | later |
| collection_members / collection_forks | later, roles and attribution |
| resource_chunks | later, user_id, resource_id, text, embedding, source offsets, permission provenance |

Content types: article, course, paper, video, podcast, repository, tool, website, social_post, social_article, inspiration, other. Status: saved, queued, in_progress, completed, archived. Metadata pending/ready/partial/failed. Use per-field provenance (og, twitter_card, html, api, manual) and keep user edits authoritative.

```sql
alter table public.resources enable row level security;
create policy "Users manage own resources" on public.resources
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create unique index resources_user_url_unique
  on public.resources (user_id, normalized_url);
```
Illustrative policy only: implement equivalent policies for every private table and composite ownership constraints for join tables. Anonymous access to the sanitized public projection only, never to the owner's private resources. Unlisted tokens validated server-side against hashed values; no broad anonymous access. Publication and unpublication transactional; invalidate caches on edits/revocation. Public pages expose only selected fields. No public service-role keys.

## Metadata pipeline
1. Parse HTTP/HTTPS only, normalize conservatively, validate credentials/ports, enforce per-user limits.
2. Insert resource and enrichment job in one transaction. Return URL-only card immediately.
3. Worker claims with atomic lease; fetch HTML with byte/time/redirect limits. Resolve and validate DNS/IP at connection time for every redirect; block loopback, private/link-local/reserved ranges, DNS rebinding and internal service endpoints. Use restricted egress where possible.
4. Always inspect Open Graph first: title, description, image, site, type, URL, article author/date/tags. If fields missing use Twitter Cards, JSON-LD, HTML metadata, and allowed domain adapters. For LinkedIn/X and any gated page, distinguish actual article metadata from sign-in pages, leave inaccessible content blank, and allow manual overrides. Do not circumvent login walls. Respect platform terms and quotas. Treat page content as untrusted; sanitize text, restrict image proxy to same SSRF controls, disallow scripts and unsafe schemes. Prefer vetted image caching or safe placeholders.
5. Optional classify and suggest tags using available metadata. Do not overwrite manual edits. Record provenance and retry bounded transient errors with backoff. Permanent blocked pages keep usable URL cards.
6. Render own dynamic Open Graph previews for public shelves using Next.js metadata/image routes. Unlisted and private pages noindex; never rely on robots.txt for authorization.

## Services and scheduled jobs
Server actions or route handlers for resource CRUD, capture, search, publication, share tokens, reminders and export. Cron claims jobs via bounded batches; use idempotent reminder/digest sends, retry recovery, leases and opt-out checks. No background promise after HTTP response without durable job. Use server-derived owner from auth, never client user_id. Audit publication changes. CSV/JSON export and account deletion including derived chunks and share tokens.

## AI coming soon
User-scoped retrieval over title/description/notes and authorized text, with PostgreSQL full-text plus vector search. Rerank if needed, cite saved resource IDs/URLs, distinguish missing content, guard against prompt injection in webpages and enforce tool authorization. Voice mode STT -> same grounded retrieval -> LLM -> TTS; transcript, interrupt/cancel, no recording by default, budget/latency controls. No live AI in MVP prototype.

## Acceptance and tests
- Capture single/bulk, duplicate links, LinkedIn/X public and blocked fixtures, missing OG, malformed URL, private IP and redirect/DNS rebinding; preserve manual overrides; job retries/idempotency.
- Auth/RLS: two users cannot read or mutate each other's resources, joins, notes, reminders or chunks; public projection includes only opted-in fields; unlisted token revoke, cache invalidation and noindex.
- UI: responsive keyboard accessible capture/filter, status and course progress, random unread, empty/error/loading states, external link target rel=noopener noreferrer.
- Sharing: anonymous public profile, private denial, explicit publication preview, copy, OG previews and fork attribution when implemented.
- AI: teaser never activates microphone or sends queries; later citation correctness, isolation, injection resistance and voice cancellation.
- CI: lint/typecheck/build, unit tests and Playwright E2E with fixture metadata and local Supabase. Monitor capture latency and metadata failures by domain.
