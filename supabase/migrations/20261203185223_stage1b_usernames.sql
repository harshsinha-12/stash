-- Stage 1b usernames: reserved names and a live availability check for onboarding.
--
--   * Reserved names (app routes, auth and brand words, impersonation-prone handles) are rejected by
--     the profiles trigger, so the rule holds for every client, not only the onboarding form.
--   * profiles is owner-only, so a signed-in user cannot look up other users' usernames directly.
--     public.username_status() answers "can I take this name?" with a single status word and nothing
--     else. It is the only SECURITY DEFINER function reachable through the Data API: EXECUTE is
--     granted to `authenticated` only and the body refuses callers without a user id.
--   * The profile validation trigger becomes SECURITY DEFINER so it can call the private helper.

-- ---------------------------------------------------------------------------------------------
-- Reserved usernames
-- ---------------------------------------------------------------------------------------------

create function private.is_reserved_username(candidate text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select candidate = any (array[
    -- App and auth routes, current and planned (/u/<name> is the public profile path).
    'about', 'account', 'admin', 'analytics', 'api', 'app', 'archive', 'ask', 'auth', 'billing',
    'blog', 'callback', 'collections', 'confirm', 'courses', 'dashboard', 'docs', 'explore',
    'favorites', 'feed', 'help', 'home', 'library', 'login', 'logout', 'new', 'notifications',
    'oauth', 'onboarding', 'password', 'pricing', 'privacy', 'profile', 'queue', 'rediscover',
    'register', 'reminders', 'reset', 'search', 'security', 'settings', 'share', 'shelves',
    'signin', 'sign-in', 'signout', 'sign-out', 'signup', 'sign-up', 'status', 'support', 'terms',
    'user', 'users', 'verify', 'welcome',
    -- Brand and staff impersonation.
    'administrator', 'moderator', 'official', 'owner', 'root', 'staff', 'stash', 'stashapp',
    'stash-team', 'superuser', 'sysadmin', 'system', 'team',
    -- Infrastructure and ambiguous values.
    'abuse', 'anonymous', 'assets', 'cdn', 'contact', 'email', 'everyone', 'mail', 'noreply',
    'no-reply', 'null', 'postmaster', 'private', 'public', 'static', 'undefined', 'webmaster', 'www'
  ]::text[]);
$$;

comment on function private.is_reserved_username(text) is 'True for usernames held back for routes, the brand and staff. Shared by the profiles trigger and username_status().';

revoke execute on function private.is_reserved_username(text) from public, anon, authenticated;

-- Extend the profile validation trigger (Stage 1a checked the time zone only). It now calls a
-- private helper, and API roles have no USAGE on the private schema, so the trigger runs as its
-- owner (SECURITY DEFINER). It only validates NEW, never writes, has a pinned empty search_path
-- and cannot be called directly (EXECUTE stays revoked from API roles).
create or replace function private.validate_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.timezone is distinct from old.timezone then
    if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
      raise exception 'invalid time zone: %', new.timezone using errcode = '22023';
    end if;
  end if;

  if new.username is not null
    and (tg_op = 'INSERT' or new.username is distinct from old.username)
    and private.is_reserved_username(new.username) then
    raise exception 'username is reserved: %', new.username
      using errcode = '23514', constraint = 'profiles_username_not_reserved';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Availability check for onboarding and account settings
-- ---------------------------------------------------------------------------------------------

create function public.username_status(candidate text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  holder uuid;
begin
  if caller is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Same rule as the profiles_username_format check constraint.
  if candidate is null or candidate !~ '^[a-z0-9][a-z0-9_-]{2,29}$' then
    return 'invalid';
  end if;

  if private.is_reserved_username(candidate) then
    return 'reserved';
  end if;

  select p.user_id into holder from public.profiles p where p.username = candidate;

  if holder is null then
    return 'available';
  elsif holder = caller then
    return 'current';
  else
    return 'taken';
  end if;
end;
$$;

comment on function public.username_status(text) is 'Availability of a username for the signed-in caller: available, current (already theirs), taken, reserved or invalid. Reveals nothing else about other profiles.';

revoke execute on function public.username_status(text) from public, anon;
grant execute on function public.username_status(text) to authenticated;
