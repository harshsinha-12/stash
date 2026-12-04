# Delivery roadmap

Stage-wise execution plan for Stash: eight MVP stages (0–7) and a post-MVP AI stage (8). Each stage ships as one or more reviewable PRs against `main` and is done when its exit criteria hold on `main`. This replaces the seven-day [delivery roadmap](PRODUCT_PLAN.md#delivery-roadmap) as the execution plan. Scope lives in the [product plan](PRODUCT_PLAN.md), technical design in [architecture](ARCHITECTURE.md) and UI in the [design system](DESIGN.md).

## Stages

| Stage | Scope | Exit criteria |
| --- | --- | --- |
| 0. Foundation | Promote the [prototype](../prototype/README.md) into the production Next.js App Router app. TypeScript, Tailwind, shadcn/Radix, [design tokens](DESIGN.md) (pastel palette, Space Grotesk/DM Sans, dark mode), app shell and sidebar. Lint, typecheck, Vitest, Playwright and GitHub Actions CI. `.env.example`. | CI green; app shell renders with no backend. |
| 1. Data, auth and security baseline | Supabase migrations for all MVP tables in the [data model](ARCHITECTURE.md#data-model), RLS on every private table, generated types. Tables marked *later* (followers, members/forks, `resource_chunks`) are deferred to the stage that needs them. Google, GitHub and email auth; onboarding (username, timezone). | Tests prove two users cannot read or mutate each other's data. |
| 2. Universal capture and enrichment | Paste single or bulk URLs; normalize and dedupe per user; insert resource and enrichment job atomically; URL-only card immediately. Leased worker with SSRF-safe fetch (DNS/IP validated on every redirect; byte, time and redirect limits). Open Graph first, then Twitter Cards, JSON-LD, HTML, URL-only fallback. Manual edits authoritative; bounded retries with backoff. See [metadata pipeline](ARCHITECTURE.md#metadata-pipeline). | Fixtures pass for LinkedIn/X public and blocked pages, missing OG, private IPs and DNS rebinding. |
| 3. Library core | Resource CRUD; status flow (saved, queued, in_progress, completed, archived); favorites, tags, collections, notes, priority. Postgres full-text search, filters, list/grid views, bulk actions. Cmd+K palette and [keyboard shortcuts](PRODUCT_PLAN.md#pages-and-keyboard-shortcuts). | All library views work end to end on real data. |
| 4. Learning and rediscovery | Forgotten Corner, Surprise Me, course progress and module checklists, Daily Queue, "I have 10 minutes", activity events, analytics (completion rate, curiosity report). [Ask Stash](PRODUCT_PLAN.md#coming-soon-ask-stash) coming-soon teaser: no microphone permission, no live queries. | Dashboard bento grid runs on live data. |
| 5. Public shelves and sharing | Private/unlisted/public visibility with explicit publication preview; sanitized public projection; hashed, revocable share tokens; `/u/[username]` and `/u/[username]/[slug]`; dynamic branded OG images; noindex and `Referrer-Policy: no-referrer` for unlisted; copy to my library. See [sharing](PRODUCT_PLAN.md#public-shelves-and-sharing-p0). | Anonymous users see only opted-in fields; revocation is immediate. |
| 6. Reminders, digest and data ownership | Timezone-aware reminders, opt-in weekly digest via Resend, idempotent cron sends, notification preferences, CSV/JSON export, account deletion. See [scheduled jobs](ARCHITECTURE.md#services-and-scheduled-jobs). | Sends are exactly-once and respect opt-out. |
| 7. Hardening and launch | Mobile/PWA; empty, error and loading states; accessibility; full security and isolation [test pass](ARCHITECTURE.md#acceptance-and-tests); Vercel deployment; docs. | Production deploy green. |
| 8. AI (post-MVP) | Opt-in auto-tagging, Ask Stash chat with pgvector and grounded citations, voice mode, browser extension, follow/fork. See [AI coming soon](ARCHITECTURE.md#ai-coming-soon). | Defined when scoped after MVP launch. |

## Sequencing

```mermaid
flowchart LR
 S0[0 Foundation] --> S1[1 Data and auth]
 S1 --> S2[2 Capture]
 S1 --> S3[3 Library]
 S2 & S3 --> S4[4 Learning]
 S2 & S3 --> S5[5 Sharing]
 S4 & S5 --> S6[6 Reminders and data]
 S4 & S5 --> S7[7 Launch]
 S6 & S7 -.-> S8[8 AI]
```

- Stages 0 and 1 are sequential: everything builds on the app shell, schema and RLS.
- Then 2 and 3 run in parallel, then 4 and 5, then 6 and 7. Each pair starts after the previous pair exits.
- MVP is complete when Stages 6 and 7 have both exited; Stage 8 follows.

## Environment variables

Stage 0 needs none and adds `.env.example` with names only. Each PR that introduces a variable adds it to `.env.example`.

### Stage 1: data and auth

| Variable | Secret? | Source |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | No | Supabase project settings (Data API); `http://127.0.0.1:54321` locally |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No | Supabase project settings (API Keys): `sb_publishable_...` key or legacy `anon` JWT. A secret key here fails the build |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes; server-only, enrichment worker and cron only (bypasses RLS) | Supabase project settings (API Keys): `sb_secret_...` key or legacy `service_role` JWT |
| `DATABASE_URL` | Yes; migrations only (`npm run db:push`), never read by the app | Supabase project > Connect > **Session pooler** (`postgres.<ref>@aws-0-<region>.pooler.supabase.com:5432`). The direct host is IPv6-only and the Transaction pooler (port 6543) is refused |
| `SUPABASE_PROJECT_REF` | No; optional, for `supabase gen types --project-id` | Subdomain of the project URL |
| `NEXT_PUBLIC_SITE_URL` | No | Production domain on Vercel. Required in production with Supabase (set at build time): auth email and OAuth links use it, never request headers. Optional for `npm run dev`. Also add it to Supabase Auth URL configuration |

App code reads these only through `src/lib/env` (`public.ts` for `NEXT_PUBLIC_*`, `server.ts` for secrets), which validates them with Zod and names any missing or malformed variable without printing its value. `npm run db:push` refuses to run unless `DATABASE_URL` points at the Stash project.

Google and GitHub OAuth client ID/secret are configured in Supabase Dashboard > Authentication > Providers, not in app env. Create them in Google Cloud Console and GitHub Developer settings with callback `https://<project-ref>.supabase.co/auth/v1/callback`.

### Stage 2: capture worker

| Variable | Secret? | Source |
| --- | --- | --- |
| `CRON_SECRET` | Yes; protects worker and cron routes | Generate, e.g. `openssl rand -hex 32`; same value configured in the scheduler |

### Stage 6: email

| Variable | Secret? | Source |
| --- | --- | --- |
| `RESEND_API_KEY` | Yes | Resend dashboard (API Keys) |
| `EMAIL_FROM` | No | Address on a domain verified in Resend, e.g. `Stash <digest@example.com>` |

### Stage 7: deployment

None with the Vercel Git integration. Only if deploying via GitHub Actions:

| Variable | Secret? | Source |
| --- | --- | --- |
| `VERCEL_TOKEN` | Yes | Vercel account settings (Tokens) |
| `VERCEL_ORG_ID` | No | `.vercel/project.json` after `vercel link` |
| `VERCEL_PROJECT_ID` | No | `.vercel/project.json` after `vercel link` |

### Stage 8: AI

| Variable | Secret? | Source |
| --- | --- | --- |
| `OPENAI_API_KEY` or `GEMINI_API_KEY` | Yes | OpenAI platform or Google AI Studio |
| STT/TTS provider keys | Yes | Provider chosen in Stage 8 |

No paid X/LinkedIn API keys are required; capture relies on public Open Graph and fallbacks. Secrets live in `.env.local` (gitignored), Vercel environment variables and GitHub Actions secrets, and are never committed. Never give a secret a `NEXT_PUBLIC_` prefix: those values ship to the browser.

## Open decisions

| Decision | Needed before | Notes |
| --- | --- | --- |
| Production domain and username for `/u/<username>` | Stage 5 | Sets production `NEXT_PUBLIC_SITE_URL`, canonical and OG URLs, and the Resend sending domain for Stage 6. |
| Scheduler: Supabase Cron or Vercel Cron | Stage 2 | Supabase Cron is recommended in [architecture](ARCHITECTURE.md#stack); Vercel Cron is the alternative. Either calls routes guarded by `CRON_SECRET`. |
