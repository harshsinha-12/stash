-- Stage 1a library: resources, collections, tags, their joins, notes and course modules.
--
-- Ownership on child and join tables is enforced twice: RLS restricts rows to the caller, and
-- composite foreign keys on (user_id, <parent id>) reference (user_id, id) on the parent, so a row
-- can only point at parents with the same owner. Foreign key checks bypass RLS, so the composite
-- key is what stops a user linking another user's resource, collection or tag by guessing its id.

-- ---------------------------------------------------------------------------------------------
-- resources
-- ---------------------------------------------------------------------------------------------

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  url text not null,
  normalized_url text not null,
  domain text not null,
  title text,
  description text,
  site_name text,
  thumbnail_url text,
  favicon_url text,
  author text,
  published_at timestamptz,
  content_type public.content_type not null default 'other',
  status public.resource_status not null default 'saved',
  favorite boolean not null default false,
  progress smallint not null default 0,
  estimated_minutes integer,
  priority smallint not null default 0,
  open_count integer not null default 0,
  metadata_status public.metadata_status not null default 'pending',
  metadata_provenance jsonb not null default '{}'::jsonb,
  resume_url text,
  target_date date,
  last_studied_at timestamptz,
  last_opened_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- One text search config throughout so the app can query with
  -- websearch_to_tsquery('english', ...). The domain is indexed whole and split on dots so
  -- "github" matches github.com.
  search_vector tsvector generated always as (
    setweight(to_tsvector('english'::regconfig, coalesce(title, '')), 'A')
    || setweight(
      to_tsvector(
        'english'::regconfig,
        coalesce(author, '') || ' ' || coalesce(site_name, '') || ' ' || domain || ' ' || replace(domain, '.', ' ')
      ),
      'B'
    )
    || setweight(to_tsvector('english'::regconfig, coalesce(description, '')), 'C')
  ) stored,
  constraint resources_user_normalized_url_key unique (user_id, normalized_url),
  constraint resources_user_id_id_key unique (user_id, id),
  constraint resources_url_format check (url ~* '^https?://' and char_length(url) <= 2048),
  constraint resources_normalized_url_format check (normalized_url ~* '^https?://' and char_length(normalized_url) <= 2048),
  constraint resources_domain_format check (domain = lower(domain) and char_length(domain) between 1 and 253),
  constraint resources_title_length check (char_length(title) <= 500),
  constraint resources_description_length check (char_length(description) <= 5000),
  constraint resources_site_name_length check (char_length(site_name) <= 200),
  constraint resources_thumbnail_url_format check (thumbnail_url ~* '^https?://' and char_length(thumbnail_url) <= 2048),
  constraint resources_favicon_url_format check (favicon_url ~* '^https?://' and char_length(favicon_url) <= 2048),
  constraint resources_resume_url_format check (resume_url ~* '^https?://' and char_length(resume_url) <= 2048),
  constraint resources_author_length check (char_length(author) <= 300),
  constraint resources_progress_range check (progress between 0 and 100),
  constraint resources_estimated_minutes_range check (estimated_minutes between 1 and 100000),
  constraint resources_priority_range check (priority between 0 and 3),
  constraint resources_open_count_nonnegative check (open_count >= 0),
  -- Per-field provenance: {"title": "og", "thumbnail_url": "manual", ...}. Keys are metadata
  -- columns, values are the source that last set them. "manual" marks user edits, which the
  -- enrichment worker must not overwrite.
  constraint resources_metadata_provenance_valid check (
    jsonb_typeof(metadata_provenance) = 'object'
    and not jsonb_path_exists(
      metadata_provenance,
      '$.keyvalue() ? (!(@.key like_regex "^(title|description|site_name|thumbnail_url|favicon_url|author|published_at|content_type|estimated_minutes)$") || @.value.type() != "string" || !(@.value like_regex "^(og|twitter_card|json_ld|html|api|manual|url)$"))'
    )
  )
);

comment on table public.resources is 'Saved links. One row per (user, normalized URL).';
comment on column public.resources.normalized_url is 'Conservatively normalized URL used for per-user dedupe; meaningful query parameters are preserved.';
comment on column public.resources.progress is 'Manual completion percentage, 0-100.';
comment on column public.resources.priority is '0 = none, 1 = low, 2 = medium, 3 = high.';
comment on column public.resources.metadata_provenance is 'Per-field metadata source: og, twitter_card, json_ld, html, api, manual or url. manual is authoritative.';
comment on column public.resources.search_vector is 'Full-text search over title (A), author/site/domain (B) and description (C).';

create index resources_user_status_created_idx on public.resources (user_id, status, created_at desc);
create index resources_user_created_idx on public.resources (user_id, created_at desc);
create index resources_user_favorite_idx on public.resources (user_id, created_at desc) where favorite;
create index resources_user_content_type_idx on public.resources (user_id, content_type);
create index resources_search_vector_idx on public.resources using gin (search_vector);

-- completed_at follows status: stamped on completion, kept when archived, cleared when reopened.
create function private.set_resource_completed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'completed' then
    new.completed_at := coalesce(new.completed_at, now());
  elsif new.status <> 'archived' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

revoke execute on function private.set_resource_completed_at() from public, anon, authenticated;

create trigger resources_set_completed_at
before insert or update of status, completed_at on public.resources
for each row execute function private.set_resource_completed_at();

create trigger resources_set_updated_at
before update on public.resources
for each row execute function private.set_updated_at();

alter table public.resources enable row level security;

create policy "Resources: owners manage their own"
on public.resources
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.resources from anon, authenticated;
grant select, insert, update, delete on table public.resources to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- collections (shelves)
-- ---------------------------------------------------------------------------------------------

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  slug text not null,
  name text not null,
  description text,
  color text,
  icon text,
  cover_url text,
  visibility public.visibility not null default 'private',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint collections_user_slug_key unique (user_id, slug),
  constraint collections_user_id_id_key unique (user_id, id),
  -- Target for published_collections, so a projection's visibility always equals the collection's.
  constraint collections_user_id_id_visibility_key unique (user_id, id, visibility),
  constraint collections_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  constraint collections_name_length check (char_length(btrim(name)) between 1 and 120),
  constraint collections_description_length check (char_length(description) <= 2000),
  constraint collections_color_format check (color ~ '^(#[0-9a-f]{6}|[a-z][a-z0-9-]{0,31})$'),
  constraint collections_icon_length check (char_length(icon) <= 64),
  constraint collections_cover_url_format check (cover_url ~* '^https://' and char_length(cover_url) <= 2048)
);

comment on table public.collections is 'User shelves. visibility is the owner''s intent; anonymous reads go through published_collections only.';
comment on column public.collections.color is 'Design token name (e.g. lilac) or lowercase #rrggbb.';

create trigger collections_set_updated_at
before update on public.collections
for each row execute function private.set_updated_at();

alter table public.collections enable row level security;

create policy "Collections: owners manage their own"
on public.collections
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.collections from anon, authenticated;
grant select, insert, update, delete on table public.collections to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- collection_resources: many-to-many shelf membership with ordering
-- ---------------------------------------------------------------------------------------------

create table public.collection_resources (
  collection_id uuid not null,
  resource_id uuid not null,
  user_id uuid not null default auth.uid(),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  -- Keys lead with user_id so uniqueness is scoped per owner (another user's insert fails the
  -- composite FK instead of revealing an existing row via a unique violation) and the primary key
  -- doubles as the index for the collection foreign key.
  constraint collection_resources_pkey primary key (user_id, collection_id, resource_id),
  constraint collection_resources_position_nonnegative check (position >= 0),
  constraint collection_resources_collection_fkey foreign key (user_id, collection_id)
    references public.collections (user_id, id) on delete cascade,
  constraint collection_resources_resource_fkey foreign key (user_id, resource_id)
    references public.resources (user_id, id) on delete cascade
);

create index collection_resources_user_resource_idx on public.collection_resources (user_id, resource_id);

alter table public.collection_resources enable row level security;

create policy "Collection resources: owners manage their own"
on public.collection_resources
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.collection_resources from anon, authenticated;
grant select, insert, update, delete on table public.collection_resources to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- tags and resource_tags
-- ---------------------------------------------------------------------------------------------

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  name text not null,
  color text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tags_user_id_id_key unique (user_id, id),
  constraint tags_name_length check (char_length(btrim(name)) between 1 and 50),
  constraint tags_color_format check (color ~ '^(#[0-9a-f]{6}|[a-z][a-z0-9-]{0,31})$')
);

-- Tag names are unique per user, case-insensitively.
create unique index tags_user_name_key on public.tags (user_id, lower(name));

create trigger tags_set_updated_at
before update on public.tags
for each row execute function private.set_updated_at();

alter table public.tags enable row level security;

create policy "Tags: owners manage their own"
on public.tags
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.tags from anon, authenticated;
grant select, insert, update, delete on table public.tags to authenticated, service_role;

create table public.resource_tags (
  resource_id uuid not null,
  tag_id uuid not null,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint resource_tags_pkey primary key (user_id, resource_id, tag_id),
  constraint resource_tags_resource_fkey foreign key (user_id, resource_id)
    references public.resources (user_id, id) on delete cascade,
  constraint resource_tags_tag_fkey foreign key (user_id, tag_id)
    references public.tags (user_id, id) on delete cascade
);

create index resource_tags_user_tag_idx on public.resource_tags (user_id, tag_id);

alter table public.resource_tags enable row level security;

create policy "Resource tags: owners manage their own"
on public.resource_tags
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.resource_tags from anon, authenticated;
grant select, insert, update, delete on table public.resource_tags to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- notes
-- ---------------------------------------------------------------------------------------------

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  resource_id uuid not null,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notes_body_length check (char_length(body) <= 50000),
  constraint notes_resource_fkey foreign key (user_id, resource_id)
    references public.resources (user_id, id) on delete cascade
);

create index notes_user_resource_idx on public.notes (user_id, resource_id);

create trigger notes_set_updated_at
before update on public.notes
for each row execute function private.set_updated_at();

alter table public.notes enable row level security;

create policy "Notes: owners manage their own"
on public.notes
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.notes from anon, authenticated;
grant select, insert, update, delete on table public.notes to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- course_modules: per-resource checklist for courses
-- ---------------------------------------------------------------------------------------------

create table public.course_modules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  resource_id uuid not null,
  title text not null,
  position integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint course_modules_title_length check (char_length(btrim(title)) between 1 and 300),
  constraint course_modules_position_nonnegative check (position >= 0),
  constraint course_modules_resource_fkey foreign key (user_id, resource_id)
    references public.resources (user_id, id) on delete cascade
);

create index course_modules_user_resource_idx on public.course_modules (user_id, resource_id, position);

create trigger course_modules_set_updated_at
before update on public.course_modules
for each row execute function private.set_updated_at();

alter table public.course_modules enable row level security;

create policy "Course modules: owners manage their own"
on public.course_modules
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.course_modules from anon, authenticated;
grant select, insert, update, delete on table public.course_modules to authenticated, service_role;
