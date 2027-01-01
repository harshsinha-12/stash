-- Stage 2: universal capture and metadata enrichment.
--
-- Capture runs as the signed-in user through capture_links(): RLS applies, the owner is always
-- auth.uid() (never a client-supplied id), and each new resource and its enrichment job are written
-- in the same transaction. The app normalizes URLs before calling it; the table constraints still
-- validate every value.
--
-- The enrichment worker runs with the service role. It claims jobs in bounded batches with a lease
-- (FOR UPDATE SKIP LOCKED), then completes or fails each one. A job's attempt number doubles as a
-- fencing token: a worker whose lease expired and whose job was claimed again cannot write stale
-- results. Manual edits are recorded by trigger and the worker never overwrites them.
--
-- Every function here is SECURITY INVOKER with a pinned search_path.

-- ---------------------------------------------------------------------------------------------
-- The page's own wording. The worker tidies some text for display (short brand names, a title
-- without the site's name in it, a description without shortened links); the page's original
-- title, description and site name are kept here when tidying changed them, next to their source
-- in metadata_provenance. Only the worker writes this column.
-- ---------------------------------------------------------------------------------------------

alter table public.resources
  add column metadata_original jsonb not null default '{}'::jsonb,
  add constraint resources_metadata_original_valid check (
    jsonb_typeof(metadata_original) = 'object'
    and not jsonb_path_exists(
      metadata_original,
      '$.keyvalue() ? (!(@.key like_regex "^(title|description|site_name)$") || @.value.type() != "string")'
    )
  );

comment on column public.resources.metadata_original is
  'Page text before display tidying, for title, description and site_name when it differed. Written by the enrichment worker only.';

-- ---------------------------------------------------------------------------------------------
-- Manual edits are authoritative: when a signed-in user sets a metadata field, its provenance
-- becomes "manual". Worker (service_role) and migration (postgres) writes are not marked.
-- Signed-in users cannot set metadata_original.
-- ---------------------------------------------------------------------------------------------

create function private.track_manual_metadata()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_fields constant text[] := array[
    'title', 'description', 'site_name', 'thumbnail_url', 'favicon_url',
    'author', 'published_at', 'content_type', 'estimated_minutes'
  ];
  v_new jsonb;
  v_old jsonb;
  v_field text;
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  new.metadata_original := case when tg_op = 'UPDATE' then old.metadata_original else '{}'::jsonb end;

  v_new := to_jsonb(new);
  v_old := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;

  foreach v_field in array v_fields loop
    if tg_op = 'UPDATE' then
      if (v_new -> v_field) is distinct from (v_old -> v_field) then
        new.metadata_provenance := new.metadata_provenance || jsonb_build_object(v_field, 'manual');
      end if;
    elsif jsonb_typeof(v_new -> v_field) <> 'null'
      and not (v_field = 'content_type' and new.content_type = 'other')
      and not (new.metadata_provenance ? v_field) then
      new.metadata_provenance := new.metadata_provenance || jsonb_build_object(v_field, 'manual');
    end if;
  end loop;

  return new;
end;
$$;

revoke execute on function private.track_manual_metadata() from public, anon, authenticated;

create trigger resources_track_manual_metadata
before insert or update of
  title, description, site_name, thumbnail_url, favicon_url, author, published_at, content_type, estimated_minutes,
  metadata_original
on public.resources
for each row execute function private.track_manual_metadata();

-- ---------------------------------------------------------------------------------------------
-- capture_links: save 1-50 links for the caller and queue enrichment for the new ones.
--
-- `links` is a JSON array of {url, normalized_url, domain, content_type?} objects. content_type is
-- an optional hint inferred from the URL (provenance "url"), which enrichment may refine. Links already in the caller's
-- library (same normalized_url) are returned as they are, with is_new = false. Rows come back in
-- input order, one per distinct normalized URL; job_id is the queued enrichment job for new links.
--
-- Per-user rate limit: at most 100 new links per 10 minutes and 1000 per day (SQLSTATE SC429).
-- Captures for one user are serialized by a transaction advisory lock, so the limit and the
-- dedupe cannot race each other.
-- ---------------------------------------------------------------------------------------------

create function public.capture_links(links jsonb)
returns table (
  id uuid,
  url text,
  normalized_url text,
  domain text,
  title text,
  description text,
  site_name text,
  thumbnail_url text,
  favicon_url text,
  author text,
  published_at timestamptz,
  content_type public.content_type,
  estimated_minutes integer,
  metadata_status public.metadata_status,
  created_at timestamptz,
  is_new boolean,
  job_id uuid
)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := (select auth.uid());
  v_new_count integer;
  v_recent integer;
  v_new_ids uuid[];
  v_job_ids uuid[];
begin
  if v_user is null then
    raise exception 'Sign in to save links.' using errcode = '42501';
  end if;

  if links is null or jsonb_typeof(links) <> 'array' then
    raise exception 'links must be a JSON array' using errcode = '22023';
  end if;

  if jsonb_array_length(links) not between 1 and 50 then
    raise exception 'Save between 1 and 50 links at a time.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(links) e
    where jsonb_typeof(e) <> 'object'
      or jsonb_typeof(e -> 'url') is distinct from 'string'
      or jsonb_typeof(e -> 'normalized_url') is distinct from 'string'
      or jsonb_typeof(e -> 'domain') is distinct from 'string'
      or (e ? 'content_type' and jsonb_typeof(e -> 'content_type') is distinct from 'string')
  ) then
    raise exception 'Each link needs url, normalized_url and domain.' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('stash.capture:' || v_user::text, 0));

  select count(*) into v_new_count
  from (select distinct e ->> 'normalized_url' as n from jsonb_array_elements(links) e) i
  where not exists (
    select 1 from public.resources r where r.user_id = v_user and r.normalized_url = i.n
  );

  if v_new_count > 0 then
    select count(*) into v_recent
    from public.resources r
    where r.user_id = v_user and r.created_at > now() - interval '10 minutes';

    if v_recent + v_new_count > 100 then
      raise exception 'You''ve saved a lot of links in the last few minutes. Try again shortly.'
        using errcode = 'SC429', hint = 'retry_after_seconds=600';
    end if;

    select count(*) into v_recent
    from public.resources r
    where r.user_id = v_user and r.created_at > now() - interval '1 day';

    if v_recent + v_new_count > 1000 then
      raise exception 'You''ve reached today''s limit for new links. Try again tomorrow.'
        using errcode = 'SC429', hint = 'retry_after_seconds=86400';
    end if;
  end if;

  with input as (
    select distinct on (e ->> 'normalized_url')
      e ->> 'url' as url,
      e ->> 'normalized_url' as normalized_url,
      lower(e ->> 'domain') as domain,
      (e ->> 'content_type')::public.content_type as content_type,
      x.ord
    from jsonb_array_elements(links) with ordinality as x(e, ord)
    order by e ->> 'normalized_url', x.ord
  ),
  inserted as (
    insert into public.resources (user_id, url, normalized_url, domain, content_type, metadata_provenance)
    select
      v_user, i.url, i.normalized_url, i.domain,
      coalesce(i.content_type, 'other'),
      case when i.content_type is null then '{}'::jsonb else '{"content_type": "url"}'::jsonb end
    from input i
    order by i.ord
    on conflict (user_id, normalized_url) do nothing
    returning public.resources.id
  ),
  queued as (
    insert into public.enrichment_jobs (user_id, resource_id)
    select v_user, ins.id from inserted ins
    returning public.enrichment_jobs.id, public.enrichment_jobs.resource_id
  )
  select coalesce(array_agg(q.resource_id), '{}'), coalesce(array_agg(q.id), '{}')
  into v_new_ids, v_job_ids
  from queued q;

  return query
  select
    r.id, r.url, r.normalized_url, r.domain, r.title, r.description, r.site_name, r.thumbnail_url,
    r.favicon_url, r.author, r.published_at, r.content_type, r.estimated_minutes, r.metadata_status,
    r.created_at, r.id = any(v_new_ids),
    (select j.id from public.enrichment_jobs j where j.user_id = v_user and j.resource_id = r.id and j.id = any(v_job_ids))
  from (
    select distinct on (e ->> 'normalized_url') e ->> 'normalized_url' as n, x.ord
    from jsonb_array_elements(links) with ordinality as x(e, ord)
    order by e ->> 'normalized_url', x.ord
  ) i
  join public.resources r on r.user_id = v_user and r.normalized_url = i.n
  order by i.ord;
end;
$$;

comment on function public.capture_links(jsonb) is
  'Save 1-50 normalized links for the caller and queue enrichment for new ones. Returns existing items for duplicates.';

revoke execute on function public.capture_links(jsonb) from public, anon;
grant execute on function public.capture_links(jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- retry_enrichment: queue another metadata attempt for one of the caller's resources and return
-- the job id. When a job is already queued or running, that job is returned instead. Limited to 5 jobs per resource per hour and
-- 100 per user per 10 minutes (SQLSTATE SC429).
-- ---------------------------------------------------------------------------------------------

create function public.retry_enrichment(target_resource_id uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_user uuid := (select auth.uid());
  v_recent integer;
  v_job uuid;
begin
  if v_user is null then
    raise exception 'Sign in to refresh links.' using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('stash.capture:' || v_user::text, 0));

  perform 1
  from public.resources r
  where r.user_id = v_user and r.id = target_resource_id
  for update;

  if not found then
    raise exception 'Link not found.' using errcode = 'P0002';
  end if;

  select j.id into v_job
  from public.enrichment_jobs j
  where j.user_id = v_user and j.resource_id = target_resource_id and j.state in ('queued', 'running');

  if v_job is not null then
    return v_job;
  end if;

  select count(*) into v_recent
  from public.enrichment_jobs j
  where j.user_id = v_user and j.resource_id = target_resource_id and j.created_at > now() - interval '1 hour';

  if v_recent >= 5 then
    raise exception 'This link was refreshed several times recently. Try again later.'
      using errcode = 'SC429', hint = 'retry_after_seconds=3600';
  end if;

  select count(*) into v_recent
  from public.enrichment_jobs j
  where j.user_id = v_user and j.created_at > now() - interval '10 minutes';

  if v_recent >= 100 then
    raise exception 'Too many refreshes in the last few minutes. Try again shortly.'
      using errcode = 'SC429', hint = 'retry_after_seconds=600';
  end if;

  update public.resources r
  set metadata_status = 'pending'
  where r.user_id = v_user and r.id = target_resource_id;

  insert into public.enrichment_jobs (user_id, resource_id)
  values (v_user, target_resource_id)
  returning public.enrichment_jobs.id into v_job;

  return v_job;
end;
$$;

comment on function public.retry_enrichment(uuid) is 'Queue another metadata attempt for one of the caller''s links.';

revoke execute on function public.retry_enrichment(uuid) from public, anon;
grant execute on function public.retry_enrichment(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Limits on queued work. Stage 1a lets signed-in users insert their own enrichment jobs directly,
-- and capture_links/retry_enrichment insert as the caller too, so the limits that bound what the
-- worker fetches are enforced here, on every job a client creates: at most 5 per link per hour
-- (as retry_enrichment) and 200 per user per 10 minutes / 2000 per day (above what the RPCs' own
-- limits allow together). Worker and service-role inserts are not limited. Serialized per user
-- with the same advisory lock as capture_links.
--
-- The per-user windows count an append-only ledger, not the job rows: deleting a resource removes
-- its jobs (cascade), which would otherwise hand the user a fresh window. Clients can neither read
-- nor write the ledger (private schema, RLS on, no policies); only this trigger does.
-- Clients have no UPDATE or DELETE on enrichment_jobs and can insert only (user_id, resource_id),
-- so they cannot re-queue, reset attempts or move next_run_at; nothing creates a job from a
-- resource insert (the only inserts are in capture_links and retry_enrichment above).
-- ---------------------------------------------------------------------------------------------

create table private.enrichment_job_ledger (
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index enrichment_job_ledger_user_time_idx on private.enrichment_job_ledger (user_id, created_at);

alter table private.enrichment_job_ledger enable row level security;

comment on table private.enrichment_job_ledger is
  'One row per enrichment job a signed-in client created. Append-only rate-limit counter that deleting links cannot reset.';

-- SECURITY DEFINER so it can write the ledger for the caller. Not exposed: private schema,
-- empty search_path, no execute for API roles. The caller's role is read from the role setting,
-- because current_user is the owner inside a definer function.
create function private.limit_enrichment_jobs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent integer;
begin
  if coalesce(pg_catalog.current_setting('role', true), '') <> 'authenticated' then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('stash.capture:' || new.user_id::text, 0));

  select count(*) into v_recent
  from public.enrichment_jobs j
  where j.user_id = new.user_id and j.resource_id = new.resource_id
    and j.created_at > now() - interval '1 hour';
  if v_recent >= 5 then
    raise exception 'This link was refreshed several times recently. Try again later.'
      using errcode = 'SC429', hint = 'retry_after_seconds=3600';
  end if;

  delete from private.enrichment_job_ledger l
  where l.user_id = new.user_id and l.created_at < now() - interval '2 days';

  select count(*) into v_recent
  from private.enrichment_job_ledger l
  where l.user_id = new.user_id and l.created_at > now() - interval '10 minutes';
  if v_recent >= 200 then
    raise exception 'Too many links are waiting for details. Try again shortly.'
      using errcode = 'SC429', hint = 'retry_after_seconds=600';
  end if;

  select count(*) into v_recent
  from private.enrichment_job_ledger l
  where l.user_id = new.user_id and l.created_at > now() - interval '1 day';
  if v_recent >= 2000 then
    raise exception 'You''ve reached today''s limit for fetching link details. Try again tomorrow.'
      using errcode = 'SC429', hint = 'retry_after_seconds=86400';
  end if;

  insert into private.enrichment_job_ledger (user_id) values (new.user_id);
  return new;
end;
$$;

revoke execute on function private.limit_enrichment_jobs() from public, anon, authenticated;

create trigger enrichment_jobs_limit_client_inserts
before insert on public.enrichment_jobs
for each row execute function private.limit_enrichment_jobs();

-- ---------------------------------------------------------------------------------------------
-- Worker functions (service role only).
-- ---------------------------------------------------------------------------------------------

-- Claim up to `batch_size` due jobs (queued and due, or running with an expired lease), leasing
-- them for `lease_seconds` and counting the attempt. `only_job_ids` restricts the claim, which the
-- post-capture kick uses to process just the jobs it created. Jobs whose lease expired on their
-- final attempt are failed first.
create function public.claim_enrichment_jobs(
  batch_size integer default 10,
  lease_seconds integer default 120,
  only_job_ids uuid[] default null
)
returns table (
  job_id uuid,
  attempt smallint,
  max_attempts smallint,
  user_id uuid,
  resource_id uuid,
  url text
)
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_limit integer := least(greatest(coalesce(batch_size, 10), 1), 50);
  v_lease interval := make_interval(secs => least(greatest(coalesce(lease_seconds, 120), 15), 900));
begin
  with exhausted as (
    update public.enrichment_jobs j
    set state = 'failed',
        lease_until = null,
        finished_at = now(),
        last_error = coalesce(j.last_error, 'Lease expired on the final attempt.')
    where j.state = 'running' and j.lease_until < now() and j.attempts >= j.max_attempts
    returning j.user_id, j.resource_id
  )
  update public.resources r
  set metadata_status = case
    when r.title is not null or r.description is not null or r.thumbnail_url is not null then 'partial'::public.metadata_status
    else 'failed'::public.metadata_status
  end
  from exhausted x
  where r.user_id = x.user_id and r.id = x.resource_id and r.metadata_status = 'pending';

  return query
  with due as (
    select j.id
    from public.enrichment_jobs j
    where (
        (j.state = 'queued' and j.next_run_at <= now())
        or (j.state = 'running' and j.lease_until < now())
      )
      and j.attempts < j.max_attempts
      and (only_job_ids is null or j.id = any(only_job_ids))
    order by j.next_run_at, j.id
    limit v_limit
    for update of j skip locked
  )
  update public.enrichment_jobs j
  set state = 'running',
      attempts = j.attempts + 1,
      lease_until = now() + v_lease
  from due, public.resources r
  where j.id = due.id and r.user_id = j.user_id and r.id = j.resource_id
  returning j.id, j.attempts, j.max_attempts, j.user_id, j.resource_id, r.url;
end;
$$;

comment on function public.claim_enrichment_jobs(integer, integer, uuid[]) is
  'Worker only. Lease up to batch_size due enrichment jobs (FOR UPDATE SKIP LOCKED).';

-- Finish a leased job and merge its metadata into the resource. `fields` maps metadata columns to
-- values and `provenance` maps the same columns to their source. `originals` optionally holds the
-- page's wording for tidied title/description/site_name values. Fields the user edited
-- (provenance "manual") and null values are skipped. Returns false when the lease was lost.
create function public.complete_enrichment_job(
  job_id uuid,
  attempt integer,
  fields jsonb,
  provenance jsonb,
  status public.metadata_status,
  originals jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_allowed constant text[] := array[
    'title', 'description', 'site_name', 'thumbnail_url', 'favicon_url',
    'author', 'published_at', 'content_type', 'estimated_minutes'
  ];
  v_user uuid;
  v_resource uuid;
  v_prov jsonb;
  v_orig jsonb;
  v_apply jsonb := '{}'::jsonb;
  v_field text;
  v_value jsonb;
  v_source text;
begin
  if status is null or status = 'pending' then
    raise exception 'status must be ready, partial or failed' using errcode = '22023';
  end if;
  if jsonb_typeof(fields) is distinct from 'object' or jsonb_typeof(provenance) is distinct from 'object'
    or jsonb_typeof(coalesce(originals, '{}'::jsonb)) is distinct from 'object' then
    raise exception 'fields, provenance and originals must be JSON objects' using errcode = '22023';
  end if;

  update public.enrichment_jobs j
  set state = 'succeeded', lease_until = null, finished_at = now(), last_error = null
  where j.id = complete_enrichment_job.job_id
    and j.state = 'running'
    and j.attempts = complete_enrichment_job.attempt
  returning j.user_id, j.resource_id into v_user, v_resource;

  if not found then
    return false;
  end if;

  -- Lock the row so a concurrent user edit lands either before (and is preserved here) or after.
  select r.metadata_provenance, r.metadata_original into v_prov, v_orig
  from public.resources r
  where r.user_id = v_user and r.id = v_resource
  for update;

  if not found then
    return true;
  end if;

  for v_field, v_value in select f.key, f.value from jsonb_each(fields) f loop
    if not (v_field = any(v_allowed)) then
      raise exception 'unknown metadata field: %', v_field using errcode = '22023';
    end if;
    continue when v_prov ->> v_field = 'manual' or jsonb_typeof(v_value) = 'null';

    v_source := provenance ->> v_field;
    if v_source is null or v_source not in ('og', 'twitter_card', 'json_ld', 'html', 'api', 'url') then
      raise exception 'invalid provenance for %: %', v_field, coalesce(v_source, 'null') using errcode = '22023';
    end if;

    v_apply := v_apply || jsonb_build_object(v_field, v_value);
    v_prov := v_prov || jsonb_build_object(v_field, v_source);
    -- Keep the page's wording for a tidied value; drop a stale one when the value is untouched.
    if v_field in ('title', 'description', 'site_name') then
      if jsonb_typeof(originals -> v_field) = 'string' then
        v_orig := v_orig || jsonb_build_object(
          v_field,
          left(originals ->> v_field, case v_field when 'description' then 5000 when 'title' then 500 else 200 end)
        );
      else
        v_orig := v_orig - v_field;
      end if;
    end if;
  end loop;

  update public.resources r
  set title = case when v_apply ? 'title' then left(v_apply ->> 'title', 500) else r.title end,
      description = case when v_apply ? 'description' then left(v_apply ->> 'description', 5000) else r.description end,
      site_name = case when v_apply ? 'site_name' then left(v_apply ->> 'site_name', 200) else r.site_name end,
      thumbnail_url = case when v_apply ? 'thumbnail_url' then v_apply ->> 'thumbnail_url' else r.thumbnail_url end,
      favicon_url = case when v_apply ? 'favicon_url' then v_apply ->> 'favicon_url' else r.favicon_url end,
      author = case when v_apply ? 'author' then left(v_apply ->> 'author', 300) else r.author end,
      published_at = case when v_apply ? 'published_at' then (v_apply ->> 'published_at')::timestamptz else r.published_at end,
      content_type = case when v_apply ? 'content_type' then (v_apply ->> 'content_type')::public.content_type else r.content_type end,
      estimated_minutes = case when v_apply ? 'estimated_minutes' then (v_apply ->> 'estimated_minutes')::integer else r.estimated_minutes end,
      metadata_provenance = v_prov,
      metadata_original = v_orig,
      metadata_status = complete_enrichment_job.status
  where r.user_id = v_user and r.id = v_resource;

  return true;
end;
$$;

comment on function public.complete_enrichment_job(uuid, integer, jsonb, jsonb, public.metadata_status, jsonb) is
  'Worker only. Finish a leased job and merge metadata without overwriting manual edits.';

-- Record a failed attempt. With `retry_in_seconds` the job is queued again after that delay unless
-- it has used all its attempts; without it the failure is permanent. A resource that ends up with
-- no metadata keeps its URL-only card: status "failed", or "partial" if it already has some.
-- Returns the job's new state, or null when the lease was lost.
create function public.fail_enrichment_job(
  job_id uuid,
  attempt integer,
  error text,
  retry_in_seconds integer default null
)
returns public.job_state
language plpgsql
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_state public.job_state;
  v_user uuid;
  v_resource uuid;
begin
  update public.enrichment_jobs j
  set state = case
        when retry_in_seconds is null or j.attempts >= j.max_attempts then 'failed'::public.job_state
        else 'queued'::public.job_state
      end,
      next_run_at = case
        when retry_in_seconds is null or j.attempts >= j.max_attempts then j.next_run_at
        else now() + make_interval(secs => least(greatest(retry_in_seconds, 1), 86400))
      end,
      finished_at = case
        when retry_in_seconds is null or j.attempts >= j.max_attempts then now()
        else null
      end,
      lease_until = null,
      last_error = left(coalesce(nullif(btrim(error), ''), 'Unknown error.'), 2000)
  where j.id = fail_enrichment_job.job_id
    and j.state = 'running'
    and j.attempts = fail_enrichment_job.attempt
  returning j.state, j.user_id, j.resource_id into v_state, v_user, v_resource;

  if not found then
    return null;
  end if;

  if v_state = 'failed' then
    update public.resources r
    set metadata_status = case
      when r.title is not null or r.description is not null or r.thumbnail_url is not null then 'partial'::public.metadata_status
      else 'failed'::public.metadata_status
    end
    where r.user_id = v_user and r.id = v_resource and r.metadata_status = 'pending';
  end if;

  return v_state;
end;
$$;

comment on function public.fail_enrichment_job(uuid, integer, text, integer) is
  'Worker only. Record a failed attempt: retry after a delay, or fail permanently and keep the URL card.';

revoke execute on function public.claim_enrichment_jobs(integer, integer, uuid[]) from public, anon, authenticated;
revoke execute on function public.complete_enrichment_job(uuid, integer, jsonb, jsonb, public.metadata_status, jsonb) from public, anon, authenticated;
revoke execute on function public.fail_enrichment_job(uuid, integer, text, integer) from public, anon, authenticated;
grant execute on function public.claim_enrichment_jobs(integer, integer, uuid[]) to service_role;
grant execute on function public.complete_enrichment_job(uuid, integer, jsonb, jsonb, public.metadata_status, jsonb) to service_role;
grant execute on function public.fail_enrichment_job(uuid, integer, text, integer) to service_role;
