-- Stage 1a publishing: the sanitized public projection and hashed share tokens.
--
-- Anonymous visitors never read private tables. Publishing copies explicitly chosen fields into
-- projection tables (published_profiles, published_collections, published_items) that carry no
-- notes, private tags, progress, reminders, activity or email. Only rows whose visibility is
-- 'public' are readable by anon/other users. Unlisted shelves have no anonymous policy at all:
-- the server validates a share token against its SHA-256 hash and reads the projection with the
-- service role (Stage 5).
--
-- Consistency guarantees enforced in the database:
--   * A published username is always the owner's current username (composite FK, ON UPDATE CASCADE).
--   * A published collection's visibility always equals the collection's visibility (composite FK,
--     ON UPDATE CASCADE), so switching public -> unlisted takes it out of anonymous reach at once.
--   * Making a profile or collection private deletes its projection in the same statement.
--   * Deleting a resource removes it from every published shelf.

-- ---------------------------------------------------------------------------------------------
-- published_profiles: public profile card (/u/[username]). A row exists only while the profile is
-- public.
-- ---------------------------------------------------------------------------------------------

create table public.published_profiles (
  user_id uuid primary key default auth.uid(),
  username text not null,
  visibility public.visibility not null default 'public',
  display_name text,
  avatar_url text,
  bio text,
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint published_profiles_username_key unique (username),
  constraint published_profiles_visibility_public check (visibility = 'public'),
  constraint published_profiles_display_name_length check (char_length(display_name) <= 80),
  constraint published_profiles_avatar_url_format check (avatar_url ~* '^https://' and char_length(avatar_url) <= 2048),
  constraint published_profiles_bio_length check (char_length(bio) <= 300),
  constraint published_profiles_profile_fkey foreign key (user_id, username, visibility)
    references public.profiles (user_id, username, profile_visibility) on update cascade on delete cascade
);

comment on table public.published_profiles is 'Sanitized public profile projection. Anonymous-readable; written only by the owner.';

create index published_profiles_profile_fkey_idx on public.published_profiles (user_id, username, visibility);

create trigger published_profiles_set_updated_at
before update on public.published_profiles
for each row execute function private.set_updated_at();

alter table public.published_profiles enable row level security;

create policy "Published profiles: anyone can read public profiles"
on public.published_profiles
for select
to anon, authenticated
using (visibility = 'public');

create policy "Published profiles: owners can publish"
on public.published_profiles
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Published profiles: owners can update"
on public.published_profiles
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Published profiles: owners can unpublish"
on public.published_profiles
for delete
to authenticated
using ((select auth.uid()) = user_id);

revoke all on table public.published_profiles from anon, authenticated;
grant select on table public.published_profiles to anon;
grant select, insert, update, delete on table public.published_profiles to authenticated, service_role;

create function private.unpublish_private_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.profile_visibility = 'private' and old.profile_visibility <> 'private' then
    delete from public.published_profiles where user_id = old.user_id;
  end if;
  return new;
end;
$$;

revoke execute on function private.unpublish_private_profile() from public, anon, authenticated;

create trigger profiles_unpublish_when_private
before update of profile_visibility on public.profiles
for each row execute function private.unpublish_private_profile();

-- ---------------------------------------------------------------------------------------------
-- published_collections: public or unlisted shelf header (/u/[username]/[slug], /share/[token]).
-- ---------------------------------------------------------------------------------------------

create table public.published_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  collection_id uuid not null,
  username text not null,
  visibility public.visibility not null,
  slug text not null,
  title text not null,
  description text,
  color text,
  icon text,
  cover_url text,
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint published_collections_collection_key unique (user_id, collection_id),
  constraint published_collections_user_slug_key unique (user_id, slug),
  constraint published_collections_user_id_id_key unique (user_id, id),
  constraint published_collections_visibility_shared check (visibility in ('public', 'unlisted')),
  constraint published_collections_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  constraint published_collections_title_length check (char_length(btrim(title)) between 1 and 120),
  constraint published_collections_description_length check (char_length(description) <= 2000),
  constraint published_collections_color_format check (color ~ '^(#[0-9a-f]{6}|[a-z][a-z0-9-]{0,31})$'),
  constraint published_collections_icon_length check (char_length(icon) <= 64),
  constraint published_collections_cover_url_format check (cover_url ~* '^https://' and char_length(cover_url) <= 2048),
  constraint published_collections_collection_fkey foreign key (user_id, collection_id, visibility)
    references public.collections (user_id, id, visibility) on update cascade on delete cascade,
  constraint published_collections_username_fkey foreign key (user_id, username)
    references public.profiles (user_id, username) on update cascade on delete cascade
);

comment on table public.published_collections is 'Sanitized shelf projection. Anon reads public rows only; unlisted rows are served server-side after share token validation.';

create index published_collections_collection_fkey_idx on public.published_collections (user_id, collection_id, visibility);
create index published_collections_username_fkey_idx on public.published_collections (user_id, username);
create index published_collections_username_slug_idx on public.published_collections (username, slug);

create trigger published_collections_set_updated_at
before update on public.published_collections
for each row execute function private.set_updated_at();

alter table public.published_collections enable row level security;

create policy "Published collections: anyone can read public shelves"
on public.published_collections
for select
to anon
using (visibility = 'public');

create policy "Published collections: members read public shelves and their own"
on public.published_collections
for select
to authenticated
using (visibility = 'public' or (select auth.uid()) = user_id);

create policy "Published collections: owners can publish"
on public.published_collections
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Published collections: owners can update"
on public.published_collections
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Published collections: owners can unpublish"
on public.published_collections
for delete
to authenticated
using ((select auth.uid()) = user_id);

revoke all on table public.published_collections from anon, authenticated;
grant select on table public.published_collections to anon;
grant select, insert, update, delete on table public.published_collections to authenticated, service_role;

create function private.unpublish_private_collection()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.visibility = 'private' and old.visibility <> 'private' then
    delete from public.published_collections where collection_id = old.id;
  end if;
  return new;
end;
$$;

revoke execute on function private.unpublish_private_collection() from public, anon, authenticated;

create trigger collections_unpublish_when_private
before update of visibility on public.collections
for each row execute function private.unpublish_private_collection();

-- ---------------------------------------------------------------------------------------------
-- published_items: explicitly chosen resource fields on a published shelf.
-- ---------------------------------------------------------------------------------------------

create table public.published_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  published_collection_id uuid not null,
  resource_id uuid,
  url text not null,
  title text,
  description text,
  site_name text,
  thumbnail_url text,
  content_type public.content_type not null default 'other',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint published_items_collection_resource_key unique (user_id, published_collection_id, resource_id),
  constraint published_items_url_format check (url ~* '^https?://' and char_length(url) <= 2048),
  constraint published_items_title_length check (char_length(title) <= 500),
  constraint published_items_description_length check (char_length(description) <= 5000),
  constraint published_items_site_name_length check (char_length(site_name) <= 200),
  constraint published_items_thumbnail_url_format check (thumbnail_url ~* '^https?://' and char_length(thumbnail_url) <= 2048),
  constraint published_items_position_nonnegative check (position >= 0),
  constraint published_items_collection_fkey foreign key (user_id, published_collection_id)
    references public.published_collections (user_id, id) on delete cascade,
  constraint published_items_resource_fkey foreign key (user_id, resource_id)
    references public.resources (user_id, id) on delete cascade
);

comment on table public.published_items is 'Sanitized resource fields on a published shelf. Readable when the parent shelf is public.';

-- Anonymous shelf pages read items by published_collection_id alone.
create index published_items_collection_position_idx on public.published_items (published_collection_id, position);
create index published_items_user_resource_idx on public.published_items (user_id, resource_id);

create trigger published_items_set_updated_at
before update on public.published_items
for each row execute function private.set_updated_at();

alter table public.published_items enable row level security;

create policy "Published items: anyone can read items on public shelves"
on public.published_items
for select
to anon
using (
  exists (
    select 1
    from public.published_collections pc
    where pc.id = published_items.published_collection_id
      and pc.visibility = 'public'
  )
);

create policy "Published items: members read public shelf items and their own"
on public.published_items
for select
to authenticated
using (
  (select auth.uid()) = user_id
  or exists (
    select 1
    from public.published_collections pc
    where pc.id = published_items.published_collection_id
      and pc.visibility = 'public'
  )
);

create policy "Published items: owners can publish"
on public.published_items
for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Published items: owners can update"
on public.published_items
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Published items: owners can unpublish"
on public.published_items
for delete
to authenticated
using ((select auth.uid()) = user_id);

revoke all on table public.published_items from anon, authenticated;
grant select on table public.published_items to anon;
grant select, insert, update, delete on table public.published_items to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- share_tokens: revocable links for unlisted shelves. Only the SHA-256 digest of the random token
-- is stored (token_hash = sha256(convert_to(token, 'UTF8'))); the plaintext is shown to the owner
-- once and never persisted. Never readable by anon. Revocation is permanent.
-- ---------------------------------------------------------------------------------------------

create table public.share_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  collection_id uuid not null,
  token_hash bytea not null,
  label text,
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  constraint share_tokens_token_hash_key unique (token_hash),
  constraint share_tokens_token_hash_sha256 check (octet_length(token_hash) = 32),
  constraint share_tokens_label_length check (char_length(label) <= 100),
  constraint share_tokens_collection_fkey foreign key (user_id, collection_id)
    references public.collections (user_id, id) on delete cascade
);

comment on table public.share_tokens is 'Hashed share tokens for unlisted shelves. Validated server-side; no anonymous access.';
comment on column public.share_tokens.token_hash is 'SHA-256 digest of the high-entropy token. The plaintext token is never stored.';

create index share_tokens_user_collection_idx on public.share_tokens (user_id, collection_id);

create function private.guard_share_token_revocation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'share token revocation is permanent' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function private.guard_share_token_revocation() from public, anon, authenticated;

create trigger share_tokens_guard_revocation
before update on public.share_tokens
for each row execute function private.guard_share_token_revocation();

alter table public.share_tokens enable row level security;

create policy "Share tokens: owners manage their own"
on public.share_tokens
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.share_tokens from anon, authenticated;
grant select, insert, delete on table public.share_tokens to authenticated;
-- Owners may relabel, change expiry or revoke; the hash and target collection are immutable.
grant update (label, expires_at, revoked_at) on table public.share_tokens to authenticated;
grant select, insert, update, delete on table public.share_tokens to service_role;
