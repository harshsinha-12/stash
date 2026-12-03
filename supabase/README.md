# Supabase database

Schema, row level security and isolation tests for Stash (roadmap Stage 1a). The app-side auth and onboarding wiring is Stage 1b.

## Local workflow

Requires Docker. The CLI runs through `npx`, so nothing is installed globally.

```sh
npx supabase@latest start            # local stack on 127.0.0.1:54321 (API) / :54322 (Postgres)
npx supabase@latest db reset         # recreate the local database from migrations/
npx supabase@latest test db          # pgTAP tests in tests/database
npx supabase@latest db lint --schema public,private
npx supabase@latest db advisors --type all
npx supabase@latest gen types --lang typescript --schema public > supabase/types/database.types.ts
npx prettier --write supabase/types/database.types.ts   # repo Prettier config (CI runs format:check)
npx supabase@latest stop
```

Regenerate `types/database.types.ts` whenever a migration changes. New migrations go through `npx supabase@latest migration new <name>`.

To try Google or GitHub sign-in locally, put `SUPABASE_AUTH_EXTERNAL_{GOOGLE,GITHUB}_{CLIENT_ID,SECRET}` in `supabase/.env` (gitignored) and set `enabled: true` for the provider in `config.jsonc`. Hosted projects configure providers in the dashboard.

## Layout

| Path | Contents |
| --- | --- |
| `config.jsonc` | Local stack config (CLI v3 format). Auth site URL `http://localhost:3000`, redirect `/auth/callback`. |
| `migrations/` | Foundation (enums, profiles, preferences, signup hook), library, reminders/activity/jobs, publishing. |
| `tests/database/` | pgTAP: schema and constraints, two-user isolation on every table, public projection and sharing. |
| `types/database.types.ts` | Generated TypeScript types for the `public` schema. |

## Security model

- RLS is enabled on every table. Owner policies use `(select auth.uid()) = user_id` with `WITH CHECK` on writes; `user_id` defaults to `auth.uid()`.
- Child and join tables reference parents through composite `(user_id, id)` foreign keys, so a row can only link resources, collections and tags with the same owner. Unique keys on those tables lead with `user_id`, so another user's insert never collides with your rows.
- Grants are explicit. `anon` and `authenticated` lose Supabase's default grants (including `TRUNCATE`) and get back only what each table needs. `anon` can only `SELECT` the three projection tables.
- `enrichment_jobs`: clients read and enqueue their own (`resource_id` only, via a column grant). Claiming, retries and results use the service role.
- `activity_events` are append-only for clients (no `UPDATE`).
- Functions live in the unexposed `private` schema with `search_path = ''`. Only the signup hook (`private.handle_new_user`) is `SECURITY DEFINER`, and `EXECUTE` is revoked from API roles.

### Public sharing

Anonymous visitors only read the sanitized projection: `published_profiles`, `published_collections` and `published_items`. These tables have no notes, tags, progress, status, reminders, activity, email or time zone columns.

- Only `visibility = 'public'` rows are readable by `anon` and by other users. There is no anonymous policy for unlisted rows.
- A projection's username and visibility are bound to the owner's profile and collection by composite foreign keys with `ON UPDATE CASCADE`. Switching a shelf from public to unlisted hides it immediately. Making a profile or collection private deletes its projection in the same statement.
- `share_tokens` stores `sha256(token)` only (32-byte `bytea`); the plaintext token is never persisted. Owners can relabel, change expiry or revoke, and revocation is permanent. Unlisted shelves are resolved server-side (Stage 5): hash the presented token, match an unrevoked, unexpired row, then read the projection with the service role.

## Remote project

Migrations have only been applied locally. Before applying them to the hosted project, confirm its Postgres major version matches `db.major_version` (17) in `config.jsonc`. The direct database host is IPv6-only, so connect through the Session pooler connection string.
