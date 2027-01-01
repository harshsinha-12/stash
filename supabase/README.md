# Supabase database

Schema, row level security and isolation tests for Stash (roadmap Stage 1a), plus usernames for onboarding (Stage 1b).

## Local workflow

Requires Docker. The Supabase CLI is a pinned dev dependency, so nothing is installed globally.

```sh
npx supabase start -x studio,edge-runtime,logflare,vector,imgproxy   # slim local stack (npm run db:start starts everything)
npm run db:reset        # recreate the local database from migrations/
npm run db:test         # pgTAP tests in tests/database
npx supabase db lint --schema public,private
npx supabase db advisors --type all
npm run db:types        # regenerate types/database.types.ts (Prettier-formatted)
npm run db:types:check  # CI: fails if the generated types are stale
npm run db:stop
```

Regenerate the types whenever a migration changes. New migrations go through `npx supabase migration new <name>`.

Email confirmation is on locally, as in the hosted project. Sign-up, magic-link and password-reset emails go to Mailpit at http://127.0.0.1:54324; the E2E suite reads them from there. Auth redirects are allowed only to `/auth/callback` on `localhost:3000`, `127.0.0.1:3000` and `127.0.0.1:3100` (Playwright).

To try Google or GitHub sign-in locally, put `SUPABASE_AUTH_EXTERNAL_{GOOGLE,GITHUB}_{CLIENT_ID,SECRET}` in `supabase/.env` (gitignored) and set `enabled: true` for the provider in `config.jsonc`. Hosted projects configure providers in the dashboard.

## Layout

| Path | Contents |
| --- | --- |
| `config.jsonc` | Local stack config (CLI v3 format). Auth site URL `http://localhost:3000`, redirect `/auth/callback`. |
| `migrations/` | Foundation (enums, profiles, preferences, signup hook), library, reminders/activity/jobs, publishing, usernames (reserved names, availability check). |
| `tests/database/` | pgTAP: schema and constraints, two-user isolation on every table, public projection and sharing, usernames. |
| `types/database.types.ts` | Generated TypeScript types for the `public` schema. |

## Security model

- RLS is enabled on every table. Owner policies use `(select auth.uid()) = user_id` with `WITH CHECK` on writes; `user_id` defaults to `auth.uid()`.
- Child and join tables reference parents through composite `(user_id, id)` foreign keys, so a row can only link resources, collections and tags with the same owner. Unique keys on those tables lead with `user_id`, so another user's insert never collides with your rows.
- Grants are explicit. `anon` and `authenticated` lose Supabase's default grants (including `TRUNCATE`) and get back only what each table needs. `anon` can only `SELECT` the three projection tables.
- `enrichment_jobs`: clients read and enqueue their own (`resource_id` only, via a column grant). Claiming, retries and results use the service role.
- `activity_events` are append-only for clients (no `UPDATE`).
- Functions live in the unexposed `private` schema with `search_path = ''` and `EXECUTE` revoked from API roles. Two of them are `SECURITY DEFINER`: the signup hook (`private.handle_new_user`) and the profile validation trigger (`private.validate_profile`, which only checks `NEW` and needs the private reserved-name helper).
- `public.username_status(candidate)` is the one function reachable through the Data API. It is `SECURITY DEFINER` so a signed-in user can ask whether a username is free without reading other profiles; it returns a single word (`available`, `current`, `taken`, `reserved` or `invalid`), refuses callers without a user id, and `anon` cannot call it.
- Reserved usernames (app routes, auth words, brand and staff names) are rejected by the profiles trigger, so the rule holds for every client.

### Public sharing

Anonymous visitors only read the sanitized projection: `published_profiles`, `published_collections` and `published_items`. These tables have no notes, tags, progress, status, reminders, activity, email or time zone columns.

- Only `visibility = 'public'` rows are readable by `anon` and by other users. There is no anonymous policy for unlisted rows.
- A projection's username and visibility are bound to the owner's profile and collection by composite foreign keys with `ON UPDATE CASCADE`. Switching a shelf from public to unlisted hides it immediately. Making a profile or collection private deletes its projection in the same statement.
- `share_tokens` stores `sha256(token)` only (32-byte `bytea`); the plaintext token is never persisted. Owners can relabel, change expiry or revoke, and revocation is permanent. Unlisted shelves are resolved server-side (Stage 5): hash the presented token, match an unrevoked, unexpired row, then read the projection with the service role.

## Remote project

`npm run db:push` applies `migrations/` to the hosted project through `DATABASE_URL` in `.env.local` (`npm run db:push -- --dry-run` previews). It refuses to run unless the URL is the Stash project's (ref `dobjhkwhlberfdwhzrir`) and not the Transaction pooler. The direct database host is IPv6-only, so use the Session pooler connection string. The hosted project runs Postgres 17, matching `db.major_version` in `config.jsonc`.

Hosted Auth settings live in the dashboard (Authentication > URL Configuration): the site URL, and one `/auth/callback**` redirect URL per origin the app runs on (for example `http://localhost:3000/auth/callback**`). The trailing `**` only allows the `?next=&flow=` query on that exact path. Keep hosts exact: never add wildcard hosts such as `https://*.vercel.app/**`, because the allow list is what stops a forged redirect target in development. In production, auth links always point to `NEXT_PUBLIC_SITE_URL`. Google and GitHub are enabled under Authentication > Providers.

### Link enrichment schedule

The Stage 2 migrations add a per-minute Supabase Cron job (`pg_cron` + `pg_net`) that calls the app's `/api/jobs/enrichment` route. It does nothing until two Vault secrets exist (`stash_site_url`, `stash_cron_secret`); setup, rotation and checks are in [docs/ENRICHMENT.md](../docs/ENRICHMENT.md#turning-on-the-schedule-hosted-project).
