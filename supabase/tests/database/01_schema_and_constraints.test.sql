-- Schema hardening, grants, constraints and triggers.
-- User A = ...0a, user B = ...0b. Fixed UUIDs keep failures readable.
begin;
create extension if not exists pgtap with schema extensions;

select plan(65);

-- Helper: per-table row counts for an owner, run with the caller's privileges (so RLS applies).
create schema tests;
grant usage on schema tests to anon, authenticated;
create function tests.rows_owned_by(owner uuid)
returns table (table_name text, row_count bigint)
language plpgsql
set search_path = ''
as $$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_attribute a on a.attrelid = c.oid
    where n.nspname = 'public' and c.relkind = 'r' and a.attname = 'user_id' and not a.attisdropped
    order by c.relname
  loop
    table_name := t.relname;
    execute format('select count(*) from public.%I where user_id = $1', t.relname) into row_count using owner;
    return next;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Structure and privileges
-- ---------------------------------------------------------------------------------------------

select tables_are(
  'public',
  array[
    'activity_events', 'collection_resources', 'collections', 'course_modules', 'enrichment_jobs',
    'notes', 'notification_preferences', 'profiles', 'published_collections', 'published_items',
    'published_profiles', 'reminders', 'resource_tags', 'resources', 'share_tokens', 'tags'
  ],
  'public schema contains exactly the Stage 1a tables'
);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'RLS is enabled on every public table'
);

select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p')
       and not exists (select 1 from pg_policy p where p.polrelid = c.oid) $$,
  'every public table has at least one policy'
);

select results_eq(
  $$ select c.relname::text collate "default", a.privilege_type::text
     from pg_class c join pg_namespace n on n.oid = c.relnamespace, lateral aclexplode(c.relacl) a
     where n.nspname = 'public' and c.relkind = 'r' and a.grantee = 'anon'::regrole
     order by 1, 2 $$,
  $$ values ('published_collections', 'SELECT'), ('published_items', 'SELECT'), ('published_profiles', 'SELECT') $$,
  'anon can only SELECT the published projection'
);

select is_empty(
  $$ select c.relname, a.privilege_type
     from pg_class c join pg_namespace n on n.oid = c.relnamespace, lateral aclexplode(c.relacl) a
     where n.nspname = 'public' and c.relkind = 'r'
       and (a.grantee = 0 or a.grantee in ('anon'::regrole, 'authenticated'::regrole))
       and a.privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER') $$,
  'API roles have no TRUNCATE, REFERENCES or TRIGGER privileges'
);

select is_empty(
  $$ select c.relname
     from pg_class c join pg_namespace n on n.oid = c.relnamespace, lateral aclexplode(c.relacl) a
     where n.nspname = 'public' and c.relkind = 'r' and a.grantee = 0 $$,
  'PUBLIC has no table privileges'
);

select results_eq(
  $$ select c.relname::text collate "default", string_agg(a.privilege_type, ',' order by a.privilege_type)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace, lateral aclexplode(c.relacl) a
     where n.nspname = 'public' and c.relkind = 'r' and a.grantee = 'authenticated'::regrole
     group by 1 order by 1 $$,
  $$ values
     ('activity_events', 'DELETE,INSERT,SELECT'),
     ('collection_resources', 'DELETE,INSERT,SELECT,UPDATE'),
     ('collections', 'DELETE,INSERT,SELECT,UPDATE'),
     ('course_modules', 'DELETE,INSERT,SELECT,UPDATE'),
     ('enrichment_jobs', 'SELECT'),
     ('notes', 'DELETE,INSERT,SELECT,UPDATE'),
     ('notification_preferences', 'INSERT,SELECT,UPDATE'),
     ('profiles', 'INSERT,SELECT,UPDATE'),
     ('published_collections', 'DELETE,INSERT,SELECT,UPDATE'),
     ('published_items', 'DELETE,INSERT,SELECT,UPDATE'),
     ('published_profiles', 'DELETE,INSERT,SELECT,UPDATE'),
     ('reminders', 'DELETE,INSERT,SELECT,UPDATE'),
     ('resource_tags', 'DELETE,INSERT,SELECT,UPDATE'),
     ('resources', 'DELETE,INSERT,SELECT,UPDATE'),
     ('share_tokens', 'DELETE,INSERT,SELECT'),
     ('tags', 'DELETE,INSERT,SELECT,UPDATE') $$,
  'authenticated has exactly the table privileges each table needs'
);

select results_eq(
  $$ select c.relname::text collate "default", a.privilege_type::text, string_agg(att.attname::text collate "default", ',' order by att.attname)
     from pg_attribute att
     join pg_class c on c.oid = att.attrelid
     join pg_namespace n on n.oid = c.relnamespace,
     lateral aclexplode(att.attacl) a
     where n.nspname = 'public' and a.grantee = 'authenticated'::regrole
     group by 1, 2 order by 1, 2 $$,
  $$ values ('enrichment_jobs', 'INSERT', 'resource_id,user_id'), ('share_tokens', 'UPDATE', 'expires_at,label,revoked_at') $$,
  'column grants limit job enqueueing and share token edits'
);

select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private')
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%') $$,
  'every public/private function pins search_path'
);

select results_eq(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'private') and p.prosecdef order by 1 $$,
  $$ values ('private.handle_new_user()'), ('private.limit_enrichment_jobs()'), ('private.validate_profile()'), ('username_status(text)') $$,
  'only the signup hook, the job-limit ledger trigger, profile validation and the username check are SECURITY DEFINER'
);

select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'private'
       and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) $$,
  'API roles cannot execute private functions'
);

select ok(
  not has_schema_privilege('anon', 'private', 'usage') and not has_schema_privilege('authenticated', 'private', 'usage'),
  'private schema is not usable by API roles'
);

select is_empty(
  $$ select c.conrelid::regclass::text, c.conname from pg_constraint c join pg_namespace n on n.oid = c.connamespace
     where c.contype = 'f' and n.nspname = 'public'
       and not exists (
         select 1 from pg_index i
         where i.indrelid = c.conrelid
           and (string_to_array(i.indkey::text, ' ')::smallint[])[1:array_length(c.conkey, 1)] = c.conkey
       ) $$,
  'every foreign key has a covering index'
);

select hasnt_column('public', 'share_tokens', 'token', 'share_tokens has no plaintext token column');
select col_type_is('public', 'share_tokens', 'token_hash', 'bytea', 'share token hashes are stored as bytea');
select is(
  (select a.amname::text from pg_class c join pg_am a on a.oid = c.relam where c.oid = 'public.resources_search_vector_idx'::regclass),
  'gin',
  'resources.search_vector has a GIN index'
);

-- ---------------------------------------------------------------------------------------------
-- Signup hook
-- ---------------------------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'b@example.test');

select results_eq(
  $$ select count(*)::int from public.profiles
     where user_id in ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000b') $$,
  $$ values (2) $$,
  'signup creates a profile per user'
);

select results_eq(
  $$ select digest_cadence::text, reminders_enabled from public.notification_preferences
     where user_id = '00000000-0000-4000-8000-00000000000a' $$,
  $$ values ('off', true) $$,
  'signup creates preferences with the digest opted out'
);

-- ---------------------------------------------------------------------------------------------
-- Resources: dedupe, ranges, URL schemes, provenance, triggers, full-text search (as user A)
-- ---------------------------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.resources (id, url, normalized_url, domain, title, author)
     values ('10000000-0000-4000-8000-00000000000a', 'https://Example.com/Post?utm_source=x',
             'https://example.com/post', 'example.com', 'Postgres row level security policies', 'Ada Lovelace') $$,
  'owner can save a resource'
);

select results_eq(
  $$ select user_id from public.resources where id = '10000000-0000-4000-8000-00000000000a' $$,
  $$ values ('00000000-0000-4000-8000-00000000000a'::uuid) $$,
  'user_id defaults to auth.uid()'
);

select throws_ok(
  $$ insert into public.resources (url, normalized_url, domain)
     values ('https://example.com/post#again', 'https://example.com/post', 'example.com') $$,
  '23505', null,
  'the same user cannot save the same normalized URL twice'
);

select throws_ok(
  $$ update public.resources set progress = 101 where id = '10000000-0000-4000-8000-00000000000a' $$,
  '23514', null,
  'progress above 100 is rejected'
);

select throws_ok(
  $$ update public.resources set progress = -1 where id = '10000000-0000-4000-8000-00000000000a' $$,
  '23514', null,
  'negative progress is rejected'
);

select lives_ok(
  $$ update public.resources set progress = 100 where id = '10000000-0000-4000-8000-00000000000a' $$,
  'progress of 100 is accepted'
);

select throws_ok(
  $$ insert into public.resources (url, normalized_url, domain)
     values ('javascript:alert(1)', 'javascript:alert(1)', 'x') $$,
  '23514', null,
  'non-HTTP(S) URLs are rejected'
);

select throws_ok(
  $$ update public.resources set thumbnail_url = 'data:image/png;base64,AAAA' where id = '10000000-0000-4000-8000-00000000000a' $$,
  '23514', null,
  'non-HTTP(S) thumbnail URLs are rejected'
);

select lives_ok(
  $$ update public.resources set metadata_provenance = '{"title": "og", "thumbnail_url": "manual", "author": "json_ld"}'
     where id = '10000000-0000-4000-8000-00000000000a' $$,
  'valid per-field provenance is accepted'
);

select throws_ok(
  $$ update public.resources set metadata_provenance = '{"title": "scraped"}' where id = '10000000-0000-4000-8000-00000000000a' $$,
  '23514', null,
  'unknown provenance source is rejected'
);

select throws_ok(
  $$ update public.resources set metadata_provenance = '{"progress": "manual"}' where id = '10000000-0000-4000-8000-00000000000a' $$,
  '23514', null,
  'provenance for a non-metadata field is rejected'
);

select throws_ok(
  $$ update public.resources set metadata_provenance = '{"title": 1}' where id = '10000000-0000-4000-8000-00000000000a' $$,
  '23514', null,
  'non-string provenance values are rejected'
);

select throws_ok(
  $$ update public.resources set metadata_provenance = '[]' where id = '10000000-0000-4000-8000-00000000000a' $$,
  '23514', null,
  'provenance must be a JSON object'
);

update public.resources set status = 'completed' where id = '10000000-0000-4000-8000-00000000000a';
select isnt(
  (select completed_at from public.resources where id = '10000000-0000-4000-8000-00000000000a'),
  null,
  'completing a resource stamps completed_at'
);

update public.resources set status = 'archived' where id = '10000000-0000-4000-8000-00000000000a';
select isnt(
  (select completed_at from public.resources where id = '10000000-0000-4000-8000-00000000000a'),
  null,
  'archiving a completed resource keeps completed_at'
);

update public.resources set status = 'saved' where id = '10000000-0000-4000-8000-00000000000a';
select is(
  (select completed_at from public.resources where id = '10000000-0000-4000-8000-00000000000a'),
  null,
  'reopening a resource clears completed_at'
);

update public.resources set description = 'Notes on tenancy', updated_at = '2000-01-01'
where id = '10000000-0000-4000-8000-00000000000a';
select is(
  (select updated_at from public.resources where id = '10000000-0000-4000-8000-00000000000a'),
  now(),
  'updated_at is maintained by trigger'
);

select results_eq(
  $$ select id from public.resources where search_vector @@ websearch_to_tsquery('english', 'policy securities') $$,
  $$ values ('10000000-0000-4000-8000-00000000000a'::uuid) $$,
  'full-text search matches stemmed title words'
);

select results_eq(
  $$ select id from public.resources where search_vector @@ websearch_to_tsquery('english', 'example') $$,
  $$ values ('10000000-0000-4000-8000-00000000000a'::uuid) $$,
  'full-text search matches a domain label'
);

select results_eq(
  $$ select id from public.resources where search_vector @@ websearch_to_tsquery('english', 'lovelace tenancy') $$,
  $$ values ('10000000-0000-4000-8000-00000000000a'::uuid) $$,
  'full-text search covers author and description'
);

-- ---------------------------------------------------------------------------------------------
-- Profiles, tags, collections
-- ---------------------------------------------------------------------------------------------

select throws_ok(
  $$ update public.profiles set username = 'Bad Name!' where user_id = '00000000-0000-4000-8000-00000000000a' $$,
  '23514', null,
  'usernames must be lowercase URL-safe handles'
);

select lives_ok(
  $$ update public.profiles set username = 'alice', timezone = 'Asia/Kolkata', onboarded_at = now()
     where user_id = '00000000-0000-4000-8000-00000000000a' $$,
  'owner can complete onboarding with a username and IANA time zone'
);

select throws_ok(
  $$ update public.profiles set timezone = 'Mars/Olympus_Mons' where user_id = '00000000-0000-4000-8000-00000000000a' $$,
  '22023', null,
  'unknown time zones are rejected'
);

select lives_ok(
  $$ insert into public.tags (name) values ('Research') $$,
  'owner can create a tag'
);

select throws_ok(
  $$ insert into public.tags (name) values ('research') $$,
  '23505', null,
  'tag names are unique per user, case-insensitively'
);

select throws_ok(
  $$ insert into public.collections (slug, name) values ('Bad Slug', 'Bad') $$,
  '23514', null,
  'collection slugs must be URL-safe'
);

select lives_ok(
  $$ insert into public.collections (id, slug, name) values ('20000000-0000-4000-8000-00000000000a', 'ai-engineering', 'AI engineering') $$,
  'owner can create a collection'
);

select throws_ok(
  $$ insert into public.collections (slug, name) values ('ai-engineering', 'Duplicate') $$,
  '23505', null,
  'collection slugs are unique per owner'
);

-- ---------------------------------------------------------------------------------------------
-- Enrichment jobs and activity events: limited client writes (as user A)
-- ---------------------------------------------------------------------------------------------

select lives_ok(
  $$ insert into public.enrichment_jobs (resource_id) values ('10000000-0000-4000-8000-00000000000a') $$,
  'owner can enqueue enrichment for their resource'
);

select throws_ok(
  $$ insert into public.enrichment_jobs (resource_id) values ('10000000-0000-4000-8000-00000000000a') $$,
  '23505', null,
  'only one active enrichment job per resource'
);

select throws_ok(
  $$ insert into public.enrichment_jobs (resource_id, state, lease_until)
     values ('10000000-0000-4000-8000-00000000000a', 'running', now() + interval '1 hour') $$,
  '42501', null,
  'clients cannot enqueue a job in a worker-controlled state'
);

select throws_ok(
  $$ update public.enrichment_jobs set state = 'succeeded' $$,
  '42501', null,
  'clients cannot update enrichment jobs'
);

select throws_ok(
  $$ delete from public.enrichment_jobs $$,
  '42501', null,
  'clients cannot delete enrichment jobs'
);

select lives_ok(
  $$ insert into public.activity_events (resource_id, event_type) values ('10000000-0000-4000-8000-00000000000a', 'opened') $$,
  'owner can log activity'
);

select throws_ok(
  $$ update public.activity_events set event_type = 'completed' $$,
  '42501', null,
  'activity events are append-only for clients'
);

-- ---------------------------------------------------------------------------------------------
-- Share tokens (as user A)
-- ---------------------------------------------------------------------------------------------

select throws_ok(
  $$ insert into public.share_tokens (collection_id, token_hash) values ('20000000-0000-4000-8000-00000000000a', '\x00') $$,
  '23514', null,
  'share token hashes must be 32-byte SHA-256 digests'
);

select lives_ok(
  $$ insert into public.share_tokens (id, collection_id, token_hash)
     values ('90000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000a', sha256(convert_to('tok-a', 'UTF8'))) $$,
  'owner can store a hashed share token'
);

select throws_ok(
  $$ update public.share_tokens set token_hash = sha256(convert_to('other', 'UTF8')) $$,
  '42501', null,
  'share token hashes are immutable for clients'
);

select lives_ok(
  $$ update public.share_tokens set revoked_at = now() where id = '90000000-0000-4000-8000-00000000000a' $$,
  'owner can revoke a share token'
);

select throws_ok(
  $$ update public.share_tokens set revoked_at = null where id = '90000000-0000-4000-8000-00000000000a' $$,
  '23514', null,
  'share token revocation is permanent'
);

-- ---------------------------------------------------------------------------------------------
-- Cross-user constraints (as user B)
-- ---------------------------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000b", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.resources (url, normalized_url, domain)
     values ('https://example.com/post', 'https://example.com/post', 'example.com') $$,
  'different users can save the same URL'
);

select throws_ok(
  $$ update public.profiles set username = 'alice' where user_id = '00000000-0000-4000-8000-00000000000b' $$,
  '23505', null,
  'usernames are globally unique'
);

select throws_ok(
  $$ update public.profiles set profile_visibility = 'public' where user_id = '00000000-0000-4000-8000-00000000000b' $$,
  '23514', null,
  'a profile cannot be public without a username'
);

select throws_ok(
  $$ update public.profiles set username = 'bob', profile_visibility = 'unlisted' where user_id = '00000000-0000-4000-8000-00000000000b' $$,
  '23514', null,
  'profiles are private or public, never unlisted'
);

-- ---------------------------------------------------------------------------------------------
-- Account deletion removes every owned row
-- ---------------------------------------------------------------------------------------------

reset role;

select ok(
  (select sum(row_count) from tests.rows_owned_by('00000000-0000-4000-8000-00000000000a')) > 0,
  'fixture rows exist for user A before deletion'
);

delete from auth.users where id = '00000000-0000-4000-8000-00000000000a';

select is_empty(
  $$ select table_name from tests.rows_owned_by('00000000-0000-4000-8000-00000000000a') where row_count > 0 $$,
  'deleting the auth user removes their rows from every table'
);

select is_empty(
  $$ select 1 from public.profiles where user_id = '00000000-0000-4000-8000-00000000000a' $$,
  'deleting the auth user removes the profile'
);

select * from finish();
rollback;
