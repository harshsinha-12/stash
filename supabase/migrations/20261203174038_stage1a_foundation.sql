-- Stage 1a foundation: shared enums, internal helpers, profiles and notification preferences.
--
-- Conventions used by every Stage 1a migration:
--   * UUID primary keys, timestamptz timestamps, owner column `user_id` defaulting to auth.uid().
--   * RLS is enabled on every table. Owner policies compare `(select auth.uid())` so the call is
--     evaluated once per statement, and update policies always carry a WITH CHECK clause.
--   * Data API grants are explicit: everything is revoked from `anon` and `authenticated` (Supabase's
--     default grants include TRUNCATE, which bypasses RLS) and only the operations each table needs
--     are granted back. `service_role` (worker, cron) bypasses RLS and gets DML only.
--   * Trigger and helper functions live in the unexposed `private` schema with a pinned, empty
--     search_path. SECURITY DEFINER is used only where a trigger must write across ownership
--     boundaries (the auth.users signup hook).

create schema if not exists private;
revoke all on schema private from public;
comment on schema private is 'Internal trigger and helper functions. Not exposed through the Data API.';

-- ---------------------------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------------------------

create type public.visibility as enum ('private', 'unlisted', 'public');

create type public.content_type as enum (
  'article',
  'course',
  'paper',
  'video',
  'podcast',
  'repository',
  'tool',
  'website',
  'social_post',
  'social_article',
  'inspiration',
  'other'
);

create type public.resource_status as enum ('saved', 'queued', 'in_progress', 'completed', 'archived');

create type public.metadata_status as enum ('pending', 'ready', 'partial', 'failed');

create type public.job_state as enum ('queued', 'running', 'succeeded', 'failed', 'cancelled');

create type public.reminder_state as enum ('scheduled', 'sent', 'dismissed', 'cancelled');

create type public.digest_cadence as enum ('off', 'weekly');

create type public.activity_event_type as enum (
  'saved',
  'opened',
  'status_changed',
  'progress_updated',
  'completed',
  'favorited',
  'unfavorited',
  'archived',
  'note_added',
  'rediscovered',
  'time_logged'
);

-- ---------------------------------------------------------------------------------------------
-- Shared trigger functions
-- ---------------------------------------------------------------------------------------------

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function private.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- profiles: one row per auth user, created by the signup trigger below.
-- Private to the owner. The public profile page reads the sanitized `published_profiles`
-- projection (see the publishing migration), never this table.
-- ---------------------------------------------------------------------------------------------

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  profile_visibility public.visibility not null default 'private',
  timezone text not null default 'UTC',
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_key unique (username),
  -- Targets for composite foreign keys from the public projection, so a published username and
  -- visibility always match the owner's profile (ON UPDATE CASCADE keeps them in sync).
  constraint profiles_user_id_username_key unique (user_id, username),
  constraint profiles_user_id_username_visibility_key unique (user_id, username, profile_visibility),
  constraint profiles_username_format check (username ~ '^[a-z0-9][a-z0-9_-]{2,29}$'),
  constraint profiles_display_name_length check (char_length(display_name) <= 80),
  constraint profiles_avatar_url_format check (avatar_url ~* '^https://' and char_length(avatar_url) <= 2048),
  constraint profiles_bio_length check (char_length(bio) <= 300),
  constraint profiles_visibility_supported check (profile_visibility in ('private', 'public')),
  constraint profiles_public_requires_username check (profile_visibility = 'private' or username is not null),
  constraint profiles_timezone_length check (char_length(timezone) between 1 and 64)
);

comment on table public.profiles is 'Per-user profile and onboarding state. Owner-only; public data is projected into published_profiles.';
comment on column public.profiles.timezone is 'IANA time zone name, validated against pg_timezone_names.';

create function private.validate_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.timezone is distinct from old.timezone then
    if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
      raise exception 'invalid time zone: %', new.timezone using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function private.validate_profile() from public, anon, authenticated;

create trigger profiles_validate
before insert or update on public.profiles
for each row execute function private.validate_profile();

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

alter table public.profiles enable row level security;

create policy "Profiles: owners manage their own profile"
on public.profiles
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.profiles from anon, authenticated;
grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.profiles to service_role;

-- ---------------------------------------------------------------------------------------------
-- notification_preferences: digest cadence and reminder opt-in, created at signup.
-- ---------------------------------------------------------------------------------------------

create table public.notification_preferences (
  user_id uuid primary key default auth.uid() references public.profiles (user_id) on delete cascade,
  digest_cadence public.digest_cadence not null default 'off',
  digest_weekday smallint not null default 1,
  digest_hour smallint not null default 9,
  reminders_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notification_preferences_digest_weekday_range check (digest_weekday between 0 and 6),
  constraint notification_preferences_digest_hour_range check (digest_hour between 0 and 23)
);

comment on table public.notification_preferences is 'Digest and reminder opt-ins. Digest is opt-in (off by default).';
comment on column public.notification_preferences.digest_weekday is 'Day to send the digest in the profile time zone, 0 = Sunday (extract(dow)).';
comment on column public.notification_preferences.digest_hour is 'Local hour (0-23) in the profile time zone.';

create trigger notification_preferences_set_updated_at
before update on public.notification_preferences
for each row execute function private.set_updated_at();

alter table public.notification_preferences enable row level security;

create policy "Notification preferences: owners manage their own"
on public.notification_preferences
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.notification_preferences from anon, authenticated;
grant select, insert, update on table public.notification_preferences to authenticated;
grant select, insert, update, delete on table public.notification_preferences to service_role;

-- ---------------------------------------------------------------------------------------------
-- Signup hook: create the profile and default preferences for every new auth user.
-- SECURITY DEFINER because the Auth service role cannot write to public tables. It lives in the
-- unexposed private schema and EXECUTE is revoked, so it is only reachable through the trigger.
-- ---------------------------------------------------------------------------------------------

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.notification_preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

-- Backfill users that signed up before this migration ran.
insert into public.profiles (user_id)
select id from auth.users
on conflict (user_id) do nothing;

insert into public.notification_preferences (user_id)
select id from auth.users
on conflict (user_id) do nothing;
