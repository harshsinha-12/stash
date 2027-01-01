-- Stage 2 capture RPC, manual-edit provenance and the leased enrichment worker functions.
-- Users: A = ...0a, B = ...0b. Jobs and resources are created through capture_links, so tests
-- look them up by normalized URL.
begin;
create extension if not exists pgtap with schema extensions;

select plan(91);

create schema tests;
grant usage on schema tests to authenticated, service_role;

-- The current job for one of A's links: the active one if any, else the newest.
create function tests.job_of(target_url text, owner uuid default '00000000-0000-4000-8000-00000000000a')
returns uuid
language sql
set search_path = ''
as $$
  select j.id from public.enrichment_jobs j
  join public.resources r on r.user_id = j.user_id and r.id = j.resource_id
  where r.normalized_url = target_url and r.user_id = owner
  order by j.state in ('queued', 'running') desc, j.created_at desc, j.id
  limit 1
$$;
grant execute on function tests.job_of(text, uuid) to authenticated, service_role;

-- A statement cannot see rows inserted by a function it calls, so capture results that a test
-- joins against other tables are stored here first.
create table tests.captured (normalized_url text, is_new boolean, job_id uuid);
grant select, insert on tests.captured to authenticated, service_role;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'b@example.test');

-- ---------------------------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------------------------

select ok(has_function_privilege('authenticated', 'public.capture_links(jsonb)', 'execute'), 'users can capture');
select ok(not has_function_privilege('anon', 'public.capture_links(jsonb)', 'execute'), 'anon cannot capture');
select ok(has_function_privilege('authenticated', 'public.retry_enrichment(uuid)', 'execute'), 'users can request a retry');
select ok(not has_function_privilege('anon', 'public.retry_enrichment(uuid)', 'execute'), 'anon cannot request a retry');
select ok(
  not has_function_privilege('authenticated', 'public.claim_enrichment_jobs(integer, integer, uuid[])', 'execute')
  and not has_function_privilege('anon', 'public.claim_enrichment_jobs(integer, integer, uuid[])', 'execute'),
  'API roles cannot claim jobs'
);
select ok(
  not has_function_privilege('authenticated', 'public.complete_enrichment_job(uuid, integer, jsonb, jsonb, public.metadata_status, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.fail_enrichment_job(uuid, integer, text, integer)', 'execute'),
  'API roles cannot complete or fail jobs'
);
select ok(
  has_function_privilege('service_role', 'public.claim_enrichment_jobs(integer, integer, uuid[])', 'execute')
  and has_function_privilege('service_role', 'public.complete_enrichment_job(uuid, integer, jsonb, jsonb, public.metadata_status, jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.fail_enrichment_job(uuid, integer, text, integer)', 'execute'),
  'the worker (service role) can claim, complete and fail jobs'
);
select ok(
  not has_function_privilege('authenticated', 'private.kick_enrichment_worker()', 'execute')
  and not has_function_privilege('service_role', 'private.kick_enrichment_worker()', 'execute'),
  'only the scheduler can call the worker kick'
);

-- ---------------------------------------------------------------------------------------------
-- capture_links as A
-- ---------------------------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select results_eq(
  $$ select normalized_url, domain, metadata_status::text, is_new
     from public.capture_links('[
       {"url": "https://Example.com/one?utm_source=x", "normalized_url": "https://example.com/one", "domain": "example.com"},
       {"url": "https://example.com/two", "normalized_url": "https://example.com/two", "domain": "EXAMPLE.com"},
       {"url": "https://example.com/one#top", "normalized_url": "https://example.com/one", "domain": "example.com"}
     ]'::jsonb) $$,
  $$ values ('https://example.com/one', 'example.com', 'pending', true), ('https://example.com/two', 'example.com', 'pending', true) $$,
  'capture returns one URL-only card per distinct link, in input order'
);

select is(
  (select url from public.resources where normalized_url = 'https://example.com/one'),
  'https://Example.com/one?utm_source=x',
  'the first occurrence keeps its original URL'
);

insert into tests.captured
select normalized_url, is_new, job_id
from public.capture_links('[{"url": "https://github.com/a/b", "normalized_url": "https://github.com/a/b", "domain": "github.com", "content_type": "repository"}]'::jsonb);

select results_eq(
  $$ select content_type::text, metadata_provenance from public.resources where normalized_url = 'https://github.com/a/b' $$,
  $$ values ('repository', '{"content_type": "url"}'::jsonb) $$,
  'a URL-derived content type hint is stored with url provenance, not as a manual edit'
);

select throws_ok(
  $$ select * from public.capture_links('[{"url": "https://example.com/z", "normalized_url": "https://example.com/z", "domain": "example.com", "content_type": "hologram"}]'::jsonb) $$,
  '22P02', null, 'content type hints must be valid content types'
);

-- Keep the rest of the scenario to the three example.com links.
reset role;
delete from public.resources where normalized_url = 'https://github.com/a/b';
set local role authenticated;

select is(
  (select count(*)::integer from public.enrichment_jobs where state = 'queued'),
  2,
  'one queued enrichment job per new resource, in the same transaction'
);

select is(
  (select count(*)::integer from public.resources where user_id = '00000000-0000-4000-8000-00000000000a'),
  2,
  'resources are owned by the caller'
);

select results_eq(
  $$ select is_new, id from public.capture_links('[{"url": "https://example.com/one", "normalized_url": "https://example.com/one", "domain": "example.com"}]'::jsonb) $$,
  $$ select false, id from public.resources where normalized_url = 'https://example.com/one' $$,
  'capturing a saved link returns the existing item'
);

select is(
  (select count(*)::integer from public.enrichment_jobs),
  2,
  'a duplicate capture does not queue another job'
);

insert into tests.captured
select normalized_url, is_new, job_id
from public.capture_links('[
  {"url": "https://example.com/three", "normalized_url": "https://example.com/three", "domain": "example.com"},
  {"url": "https://example.com/two", "normalized_url": "https://example.com/two", "domain": "example.com"}
]'::jsonb);

select results_eq(
  $$ select normalized_url, is_new, job_id = tests.job_of(normalized_url)
     from tests.captured where normalized_url like 'https://example.com/%' order by is_new desc $$,
  $$ values ('https://example.com/three', true, true), ('https://example.com/two', false, null::boolean) $$,
  'a mixed batch saves new links (returning their queued job) and returns existing ones without a job'
);

select throws_ok(
  $$ select * from public.capture_links('{"url": "https://example.com"}'::jsonb) $$,
  '22023', null, 'links must be an array'
);
select throws_ok($$ select * from public.capture_links('[]'::jsonb) $$, '22023', null, 'empty batches are rejected');
select throws_ok(
  $$ select * from public.capture_links((
       select jsonb_agg(jsonb_build_object('url', 'https://example.com/' || n, 'normalized_url', 'https://example.com/' || n, 'domain', 'example.com'))
       from generate_series(1, 51) n)) $$,
  '22023', null, 'batches are capped at 50 links'
);
select throws_ok(
  $$ select * from public.capture_links('[{"url": "https://example.com/x", "normalized_url": "https://example.com/x"}]'::jsonb) $$,
  '22023', null, 'every link needs url, normalized_url and domain'
);
select throws_ok(
  $$ select * from public.capture_links('[{"url": "javascript:alert(1)", "normalized_url": "javascript:alert(1)", "domain": "example.com"}]'::jsonb) $$,
  '23514', null, 'non-http(s) URLs violate the table constraints'
);

-- Manual edits ------------------------------------------------------------------------------------

update public.resources set title = 'My own title', content_type = 'course'
where normalized_url = 'https://example.com/one';

select is(
  (select metadata_provenance from public.resources where normalized_url = 'https://example.com/one'),
  '{"title": "manual", "content_type": "manual"}'::jsonb,
  'user edits mark the changed fields as manual'
);

update public.resources set title = 'My own title', favorite = true
where normalized_url = 'https://example.com/one';

select is(
  (select metadata_provenance from public.resources where normalized_url = 'https://example.com/one'),
  '{"title": "manual", "content_type": "manual"}'::jsonb,
  'unchanged values and non-metadata columns are not marked'
);

insert into public.resources (url, normalized_url, domain, title)
values ('https://example.com/typed', 'https://example.com/typed', 'example.com', 'Typed by hand');

select is(
  (select metadata_provenance from public.resources where normalized_url = 'https://example.com/typed'),
  '{"title": "manual"}'::jsonb,
  'metadata typed in on insert is manual'
);

-- Retry requests ---------------------------------------------------------------------------------

select is(
  public.retry_enrichment((select id from public.resources where normalized_url = 'https://example.com/one')),
  tests.job_of('https://example.com/one'),
  'retry while a job is active returns that job'
);
select is(
  (select count(*)::integer from public.enrichment_jobs j join public.resources r on r.id = j.resource_id where r.normalized_url = 'https://example.com/one'),
  1,
  'no duplicate job is queued'
);

-- ---------------------------------------------------------------------------------------------
-- B: per-user dedupe, isolation and rate limits
-- ---------------------------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000b", "role": "authenticated"}';

select results_eq(
  $$ select normalized_url, is_new from public.capture_links('[{"url": "https://example.com/one", "normalized_url": "https://example.com/one", "domain": "example.com"}]'::jsonb) $$,
  $$ values ('https://example.com/one', true) $$,
  'dedupe is per user: B saves the same link as a new item'
);

select is(
  (select count(*)::integer from public.resources),
  1,
  'B only sees their own resources'
);

select throws_ok(
  $$ select public.retry_enrichment((select id from public.resources where normalized_url = 'https://example.com/two' limit 1)) $$,
  'P0002', null, 'B cannot retry a link they do not own (not even by guessing)'
);

select throws_ok(
  $$ select public.retry_enrichment('00000000-0000-4000-8000-000000000000') $$,
  'P0002', null, 'unknown resources are not found'
);

select throws_ok(
  $$ select * from public.claim_enrichment_jobs() $$,
  '42501', null, 'users cannot claim jobs'
);

reset role;
-- 99 more links for B in the last ten minutes: 100 in total, the limit.
insert into public.resources (user_id, url, normalized_url, domain, created_at)
select '00000000-0000-4000-8000-00000000000b', 'https://bulk.example/' || n, 'https://bulk.example/' || n, 'bulk.example', now() - interval '1 minute'
from generate_series(1, 99) n;
set local role authenticated;

select throws_ok(
  $$ select * from public.capture_links('[{"url": "https://example.com/over", "normalized_url": "https://example.com/over", "domain": "example.com"}]'::jsonb) $$,
  'SC429', null, 'new captures beyond 100 per 10 minutes are rate limited'
);

select results_eq(
  $$ select is_new from public.capture_links('[{"url": "https://bulk.example/7", "normalized_url": "https://bulk.example/7", "domain": "bulk.example"}]'::jsonb) $$,
  $$ values (false) $$,
  'duplicates do not count against the limit'
);

reset role;
update public.resources set created_at = now() - interval '2 hours' where user_id = '00000000-0000-4000-8000-00000000000b';
insert into public.resources (user_id, url, normalized_url, domain, created_at)
select '00000000-0000-4000-8000-00000000000b', 'https://day.example/' || n, 'https://day.example/' || n, 'day.example', now() - interval '3 hours'
from generate_series(1, 900) n;
set local role authenticated;

select throws_ok(
  $$ select * from public.capture_links('[{"url": "https://example.com/daily", "normalized_url": "https://example.com/daily", "domain": "example.com"}]'::jsonb) $$,
  'SC429', null, 'new captures beyond 1000 per day are rate limited'
);

reset role;
delete from public.resources where user_id = '00000000-0000-4000-8000-00000000000b' and domain in ('bulk.example', 'day.example');

set local role authenticated;
set local request.jwt.claims to '{"role": "authenticated"}';
select throws_ok(
  $$ select * from public.capture_links('[{"url": "https://example.com/x", "normalized_url": "https://example.com/x", "domain": "example.com"}]'::jsonb) $$,
  '42501', null, 'capture requires a signed-in user'
);

-- ---------------------------------------------------------------------------------------------
-- Worker: claim, complete, fail (service role)
-- ---------------------------------------------------------------------------------------------

reset role;
set local role service_role;

-- Queued jobs: A /one, /two, /three; B /one.
select is(
  (select count(*)::integer from public.claim_enrichment_jobs(2, 120) c where c.url ~* '^https://example\.com/'),
  2,
  'claims are bounded by batch_size and carry the URL to fetch'
);
select is(
  (select count(*)::integer from public.enrichment_jobs where state = 'running' and attempts = 1 and lease_until = now() + interval '120 seconds'),
  2,
  'claimed jobs are running with a lease and a counted attempt'
);
select is(
  (select count(*)::integer from public.claim_enrichment_jobs(10, 120)),
  2,
  'the next claim only gets jobs that are not leased'
);
select is_empty(
  $$ select * from public.claim_enrichment_jobs(10, 120) $$,
  'nothing is claimable while every job is leased'
);

-- Complete A /one: title and content type are manual, description and image are new.
select ok(
  public.complete_enrichment_job(
    tests.job_of('https://example.com/one') , 1,
    '{"title": "OG title", "description": "OG description", "thumbnail_url": "https://cdn.example.com/a.png", "content_type": "article", "author": null}'::jsonb,
    '{"title": "og", "description": "og", "thumbnail_url": "og", "content_type": "og", "author": "og"}'::jsonb,
    'ready'
  ),
  'completing a leased job succeeds'
);

select results_eq(
  $$ select title, description, thumbnail_url, content_type::text, author, metadata_status::text, metadata_provenance
     from public.resources where user_id = '00000000-0000-4000-8000-00000000000a' and normalized_url = 'https://example.com/one' $$,
  $$ values ('My own title', 'OG description', 'https://cdn.example.com/a.png', 'course', null::text, 'ready',
             '{"title": "manual", "content_type": "manual", "description": "og", "thumbnail_url": "og"}'::jsonb) $$,
  'enrichment fills empty fields, records provenance and never overwrites manual edits'
);

select is(
  (select state::text from public.enrichment_jobs where id = tests.job_of('https://example.com/one') and user_id = '00000000-0000-4000-8000-00000000000a'),
  'succeeded',
  'the job is marked succeeded'
);

select ok(
  not public.complete_enrichment_job(
    (select id from public.enrichment_jobs where user_id = '00000000-0000-4000-8000-00000000000a' and state = 'succeeded' limit 1), 1,
    '{"description": "late"}'::jsonb, '{"description": "og"}'::jsonb, 'ready'
  ),
  'completing a finished job again is a no-op (idempotent)'
);

select throws_ok(
  $$ select public.complete_enrichment_job(tests.job_of('https://example.com/two'), 1, '{"title": "x"}'::jsonb, '{"title": "scraped"}'::jsonb, 'ready') $$,
  '22023', null, 'unknown provenance sources are rejected'
);
select throws_ok(
  $$ select public.complete_enrichment_job(tests.job_of('https://example.com/two'), 1, '{"progress": 50}'::jsonb, '{"progress": "og"}'::jsonb, 'ready') $$,
  '22023', null, 'only metadata columns can be written'
);
select throws_ok(
  $$ select public.complete_enrichment_job(tests.job_of('https://example.com/two'), 1, '{}'::jsonb, '{}'::jsonb, 'pending') $$,
  '22023', null, 'a completed job cannot leave the resource pending'
);

-- Transient failure on /two: back off and retry.
select is(
  public.fail_enrichment_job(tests.job_of('https://example.com/two'), 1, 'HTTP 503', 60)::text,
  'queued',
  'a transient failure re-queues the job'
);
select results_eq(
  $$ select state::text, lease_until, next_run_at, last_error from public.enrichment_jobs where id = tests.job_of('https://example.com/two') $$,
  $$ values ('queued', null::timestamptz, now() + interval '60 seconds', 'HTTP 503') $$,
  'the retry is scheduled after the backoff and the lease is released'
);
select is(
  (select metadata_status::text from public.resources where normalized_url = 'https://example.com/two'),
  'pending',
  'the resource stays pending while retries remain'
);
select is(
  public.fail_enrichment_job(tests.job_of('https://example.com/two'), 1, 'stale', 60),
  null,
  'a worker that lost its lease cannot record a failure'
);
select is_empty(
  $$ select * from public.claim_enrichment_jobs(10, 120, array[tests.job_of('https://example.com/two')]) $$,
  'a backed-off job is not claimable before next_run_at'
);

-- Expired lease: another worker reclaims the job; the first worker is fenced out.
reset role;
update public.enrichment_jobs set lease_until = now() - interval '1 second'
where id = tests.job_of('https://example.com/three');
set local role service_role;

select results_eq(
  $$ select job_id, attempt::integer from public.claim_enrichment_jobs(10, 120, array[tests.job_of('https://example.com/three')]) $$,
  $$ values (tests.job_of('https://example.com/three'), 2) $$,
  'a job with an expired lease is reclaimed with the next attempt number'
);
select ok(
  not public.complete_enrichment_job(tests.job_of('https://example.com/three'), 1, '{"title": "stale"}'::jsonb, '{"title": "og"}'::jsonb, 'ready'),
  'the original worker cannot complete after losing its lease'
);
select is(
  (select title from public.resources where normalized_url = 'https://example.com/three'),
  null,
  'stale results are not written'
);

-- Permanent failure on /three: the URL-only card stays usable.
select is(
  public.fail_enrichment_job(tests.job_of('https://example.com/three'), 2, 'Blocked address', null)::text,
  'failed',
  'a permanent failure fails the job'
);
select results_eq(
  $$ select url, metadata_status::text from public.resources where normalized_url = 'https://example.com/three' $$,
  $$ values ('https://example.com/three', 'failed') $$,
  'the resource keeps its URL and is marked failed'
);
select isnt(
  (select finished_at from public.enrichment_jobs where id = tests.job_of('https://example.com/three')),
  null,
  'failed jobs record when they finished'
);

-- Final attempt: retries stop at max_attempts and a resource with some metadata is partial.
reset role;
update public.enrichment_jobs set attempts = max_attempts - 1, next_run_at = now() - interval '1 second'
where id = tests.job_of('https://example.com/two');
update public.resources set description = 'Typed earlier' where normalized_url = 'https://example.com/two';
set local role service_role;

select is(
  (select attempt::integer from public.claim_enrichment_jobs(10, 120, array[tests.job_of('https://example.com/two')])),
  5,
  'the final attempt is claimable'
);
select is(
  public.fail_enrichment_job(tests.job_of('https://example.com/two'), 5, 'HTTP 503', 60)::text,
  'failed',
  'no retry is scheduled after the last attempt'
);
select is(
  (select metadata_status::text from public.resources where normalized_url = 'https://example.com/two'),
  'partial',
  'a resource that already has some metadata ends up partial'
);

-- Lease expired on the final attempt: the next claim gives up on it.
reset role;
update public.enrichment_jobs
set attempts = max_attempts, lease_until = now() - interval '1 second'
where user_id = '00000000-0000-4000-8000-00000000000b';
set local role service_role;

select is_empty(
  $$ select * from public.claim_enrichment_jobs(10, 120) $$,
  'exhausted jobs are not claimed again'
);
select results_eq(
  $$ select j.state::text, r.metadata_status::text from public.enrichment_jobs j
     join public.resources r on r.id = j.resource_id
     where j.user_id = '00000000-0000-4000-8000-00000000000b' $$,
  $$ values ('failed', 'failed') $$,
  'a job whose final lease expired is failed and its card stays URL-only'
);

-- ---------------------------------------------------------------------------------------------
-- Retry after failure (as A)
-- ---------------------------------------------------------------------------------------------

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select isnt(
  public.retry_enrichment((select id from public.resources where normalized_url = 'https://example.com/three')),
  null,
  'users can retry a failed link'
);
select results_eq(
  $$ select r.metadata_status::text, count(j.*) filter (where j.state = 'queued')::integer
     from public.resources r join public.enrichment_jobs j on j.resource_id = r.id
     where r.normalized_url = 'https://example.com/three' group by 1 $$,
  $$ values ('pending', 1) $$,
  'a retry sets the card pending and queues a fresh job'
);

reset role;
insert into public.enrichment_jobs (user_id, resource_id, state, finished_at)
select '00000000-0000-4000-8000-00000000000a', r.id, 'failed', now()
from public.resources r, generate_series(1, 4)
where r.normalized_url = 'https://example.com/two' and r.user_id = '00000000-0000-4000-8000-00000000000a';
set local role authenticated;

select throws_ok(
  $$ select public.retry_enrichment((select id from public.resources where normalized_url = 'https://example.com/two')) $$,
  'SC429', null, 'retries are limited to 5 per link per hour'
);

-- A user edit racing the worker: the edit wins.
reset role;
set local role service_role;
select is(
  (select count(*)::integer from public.claim_enrichment_jobs(10, 120, array[tests.job_of('https://example.com/three')])),
  1,
  'the retried job is claimable'
);
reset role;
update public.resources set thumbnail_url = 'https://cdn.example.com/old.png'
where user_id = '00000000-0000-4000-8000-00000000000a' and normalized_url = 'https://example.com/three';
set local role authenticated;
update public.resources set thumbnail_url = null where normalized_url = 'https://example.com/three';
reset role;
set local role service_role;
select ok(
  public.complete_enrichment_job(
    tests.job_of('https://example.com/three'), 1,
    '{"title": "Fetched title", "thumbnail_url": "https://cdn.example.com/b.png", "estimated_minutes": 7, "published_at": "2026-11-30T10:00:00Z"}'::jsonb,
    '{"title": "json_ld", "thumbnail_url": "og", "estimated_minutes": "html", "published_at": "og"}'::jsonb,
    'partial'
  ),
  'the retry completes'
);
select results_eq(
  $$ select title, thumbnail_url, estimated_minutes, published_at, metadata_status::text, metadata_provenance
     from public.resources where user_id = '00000000-0000-4000-8000-00000000000a' and normalized_url = 'https://example.com/three' $$,
  $$ values ('Fetched title', null::text, 7, '2026-11-30T10:00:00Z'::timestamptz, 'partial',
             '{"title": "json_ld", "thumbnail_url": "manual", "estimated_minutes": "html", "published_at": "og"}'::jsonb) $$,
  'a field the user cleared stays cleared; other fields and provenance are filled'
);

-- ---------------------------------------------------------------------------------------------
-- Page wording kept next to tidied values (metadata_original)
-- ---------------------------------------------------------------------------------------------

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
insert into tests.captured
select normalized_url, is_new, job_id from public.capture_links(
  '[{"url": "https://example.com/five", "normalized_url": "https://example.com/five", "domain": "example.com"}]'::jsonb
);
update public.resources
set metadata_original = '{"title": "forged"}'::jsonb, description = 'My own notes'
where normalized_url = 'https://example.com/five';
select is(
  (select metadata_original from public.resources where normalized_url = 'https://example.com/five'),
  '{}'::jsonb,
  'signed-in users cannot write the page wording'
);

reset role;
set local role service_role;
insert into tests.captured (job_id)
select job_id from public.claim_enrichment_jobs(10, 120, array[tests.job_of('https://example.com/five')]);
select ok(
  public.complete_enrichment_job(
    tests.job_of('https://example.com/five'), 1,
    '{"title": "supabase/supabase", "description": "Tidied", "site_name": "X"}'::jsonb,
    '{"title": "og", "description": "og", "site_name": "og"}'::jsonb,
    'ready',
    '{"title": "GitHub - supabase/supabase", "description": "Tidied 🌐 https://t.co/x", "site_name": "X (formerly Twitter)"}'::jsonb
  ),
  'a job completes with the page wording'
);
select results_eq(
  $$ select title, description, site_name, metadata_original from public.resources
     where user_id = '00000000-0000-4000-8000-00000000000a' and normalized_url = 'https://example.com/five' $$,
  $$ values ('supabase/supabase', 'My own notes', 'X',
             '{"title": "GitHub - supabase/supabase", "site_name": "X (formerly Twitter)"}'::jsonb) $$,
  'the page wording is kept for tidied fields, never for a field the user edited'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
insert into tests.captured (job_id)
select public.retry_enrichment(id) from public.resources where normalized_url = 'https://example.com/five';
reset role;
set local role service_role;
insert into tests.captured (job_id)
select job_id from public.claim_enrichment_jobs(10, 120, array[tests.job_of('https://example.com/five')]);
select ok(
  public.complete_enrichment_job(
    tests.job_of('https://example.com/five'), 1,
    '{"title": "supabase/supabase"}'::jsonb, '{"title": "og"}'::jsonb, 'ready'
  ),
  'a later job completes without page wording'
);
select is(
  (select metadata_original from public.resources
   where user_id = '00000000-0000-4000-8000-00000000000a' and normalized_url = 'https://example.com/five'),
  '{"site_name": "X (formerly Twitter)"}'::jsonb,
  'a value stored as the page had it drops its stale original'
);

reset role;
select throws_ok(
  $$ update public.resources set metadata_original = '{"author": "x"}'::jsonb
     where user_id = '00000000-0000-4000-8000-00000000000a' and normalized_url = 'https://example.com/five' $$,
  '23514', null, 'only title, description and site_name can have an original'
);

-- ---------------------------------------------------------------------------------------------
-- Limits hold for jobs inserted directly through the API, not only through the RPCs
-- ---------------------------------------------------------------------------------------------

reset role;
-- /five already has 2 jobs this hour; 3 more (as the worker would leave them) makes 5.
insert into public.enrichment_jobs (user_id, resource_id, state, finished_at)
select r.user_id, r.id, 'succeeded', now() from public.resources r, generate_series(1, 3)
where r.user_id = '00000000-0000-4000-8000-00000000000a' and r.normalized_url = 'https://example.com/five';
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
select throws_ok(
  $$ insert into public.enrichment_jobs (user_id, resource_id)
     select user_id, id from public.resources where normalized_url = 'https://example.com/five' $$,
  'SC429', null, 'a direct insert cannot queue a sixth job for one link within an hour'
);

-- B has queued 200 jobs in the last 10 minutes (seeded as the worker would leave them).
reset role;
insert into public.resources (user_id, url, normalized_url, domain)
select '00000000-0000-4000-8000-00000000000b', 'https://bulk.example/' || g, 'https://bulk.example/' || g, 'bulk.example'
from generate_series(1, 200) g;
insert into public.enrichment_jobs (user_id, resource_id, state, finished_at)
select user_id, id, 'succeeded', now() from public.resources
where user_id = '00000000-0000-4000-8000-00000000000b' and domain = 'bulk.example';
-- ...and the ledger has counted them, as it does for every job a client creates.
insert into private.enrichment_job_ledger (user_id)
select '00000000-0000-4000-8000-00000000000b' from generate_series(1, 200);
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
insert into public.resources (user_id, url, normalized_url, domain)
values ('00000000-0000-4000-8000-00000000000b', 'https://direct.example/one', 'https://direct.example/one', 'direct.example');
select throws_ok(
  $$ insert into public.enrichment_jobs (user_id, resource_id)
     select user_id, id from public.resources where normalized_url = 'https://direct.example/one' $$,
  'SC429', null, 'a direct insert cannot queue more than 200 jobs per user in 10 minutes'
);

-- Deleting links (which cascades to their jobs) does not hand back a fresh window.
delete from public.resources where user_id = '00000000-0000-4000-8000-00000000000b' and domain = 'bulk.example';
select throws_ok(
  $$ insert into public.enrichment_jobs (user_id, resource_id)
     select user_id, id from public.resources where normalized_url = 'https://direct.example/one' $$,
  'SC429', null, 'deleting links does not reset the per-user window'
);
select throws_ok(
  $$ select count(*) from private.enrichment_job_ledger $$,
  '42501', null, 'signed-in users cannot read the ledger'
);

-- A client cannot re-queue work or reset its state.
select throws_ok(
  $$ update public.enrichment_jobs set state = 'queued', attempts = 0, next_run_at = now(), lease_until = null
     where user_id = '00000000-0000-4000-8000-00000000000b' $$,
  '42501', null, 'signed-in users cannot update jobs (no re-queue, attempts or next_run_at reset)'
);
select throws_ok(
  $$ delete from public.enrichment_jobs where user_id = '00000000-0000-4000-8000-00000000000b' $$,
  '42501', null, 'signed-in users cannot delete jobs (no delete and re-insert around the per-link window)'
);
select throws_ok(
  $$ insert into public.enrichment_jobs (user_id, resource_id, state, attempts, next_run_at)
     select user_id, id, 'queued', 0, now() from public.resources where normalized_url = 'https://direct.example/one' $$,
  '42501', null, 'a direct insert can set only user_id and resource_id'
);

-- A link inserted directly has no job, and the worker only ever claims jobs.
insert into public.resources (user_id, url, normalized_url, domain)
values ('00000000-0000-4000-8000-00000000000b', 'https://orphan.example/x', 'https://orphan.example/x', 'orphan.example');
reset role;
select is(
  (select count(*)::integer from public.enrichment_jobs j join public.resources r on r.id = j.resource_id
   where r.normalized_url = 'https://orphan.example/x'),
  0,
  'inserting a link directly does not create a job'
);
set local role service_role;
select is(
  (select count(*)::integer from public.claim_enrichment_jobs(50, 120)),
  0,
  'the worker claims nothing for links without a job'
);
reset role;

reset role;
set local role service_role;
select lives_ok(
  $$ insert into public.enrichment_jobs (user_id, resource_id)
     select user_id, id from public.resources where normalized_url = 'https://direct.example/one' $$,
  'the worker''s own inserts are not limited'
);
reset role;
update public.enrichment_jobs set state = 'succeeded', finished_at = now()
where user_id = '00000000-0000-4000-8000-00000000000b' and state = 'queued';

-- ---------------------------------------------------------------------------------------------
-- Scheduler
-- ---------------------------------------------------------------------------------------------

reset role;

select ok(
  not exists (select 1 from pg_extension where extname = 'pg_cron')
  or exists (select 1 from cron.job where jobname = 'stash-enrichment-worker' and schedule = '* * * * *'),
  'the worker is scheduled every minute when pg_cron is available'
);

select is(
  (select count(*)::integer from public.enrichment_jobs where state = 'queued' and next_run_at <= now()),
  0,
  'no job is due right now'
);
select is(private.kick_enrichment_worker(), null, 'the kick sends nothing when no job is due');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
select is(
  (select count(*)::integer from public.capture_links('[{"url": "https://example.com/four", "normalized_url": "https://example.com/four", "domain": "example.com"}]'::jsonb)),
  1,
  'a new capture queues a due job'
);
reset role;
select is(
  (select count(*)::integer from vault.decrypted_secrets where name in ('stash_site_url', 'stash_cron_secret')),
  0,
  'no worker secrets are configured locally'
);
select is(private.kick_enrichment_worker(), null, 'without Vault secrets the kick sends nothing');

select * from finish();
rollback;
