-- Two-user isolation across every table: user B attacks user A's rows.
-- Users: A = ...0a (alice), B = ...0b (bob), C = ...0c (carol, private profile, never published).
-- Ids: resources 1..., collections 2..., tags 3..., notes 4..., course modules 5..., reminders 6...,
-- activity events 7..., enrichment jobs 8..., share tokens 9..., published collections c...,
-- published items d...; the last hex digit names the owner.
begin;
create extension if not exists pgtap with schema extensions;

select plan(83);

create schema tests;
grant usage on schema tests to anon, authenticated;

-- Number of rows a statement affected, run with the caller's privileges (so RLS applies).
create function tests.affected(statement text)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  n integer;
begin
  execute statement;
  get diagnostics n = row_count;
  return n;
end;
$$;
grant execute on function tests.affected(text) to anon, authenticated;

-- Rows of each table owned by `owner` that the caller can see.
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
grant execute on function tests.rows_owned_by(uuid) to authenticated;

-- Digest of every row an owner has in each table, used to prove nothing changed.
create function tests.fingerprint(owner uuid)
returns table (table_name text, digest text)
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
    execute format(
      'select md5(coalesce(string_agg(x::text, %L order by x::text), %L)) from public.%I x where x.user_id = $1',
      '|', '', t.relname
    ) into digest using owner;
    return next;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Fixtures (as postgres): one row per table for A and for B.
-- ---------------------------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'b@example.test'),
  ('00000000-0000-4000-8000-00000000000c', 'c@example.test');

update public.profiles set username = 'alice', profile_visibility = 'public', bio = 'A private bio'
where user_id = '00000000-0000-4000-8000-00000000000a';
update public.profiles set username = 'bob', profile_visibility = 'public'
where user_id = '00000000-0000-4000-8000-00000000000b';
update public.profiles set username = 'carol'
where user_id = '00000000-0000-4000-8000-00000000000c';

insert into public.resources (id, user_id, url, normalized_url, domain, title) values
  ('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', 'https://a.example/1', 'https://a.example/1', 'a.example', 'A secret'),
  ('10000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', 'https://b.example/1', 'https://b.example/1', 'b.example', 'B title');

insert into public.collections (id, user_id, slug, name, visibility) values
  ('20000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', 'a-shelf', 'A shelf', 'unlisted'),
  ('20000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', 'b-shelf', 'B shelf', 'unlisted'),
  ('21000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', 'b-spare', 'B spare', 'unlisted');

insert into public.collection_resources (collection_id, resource_id, user_id) values
  ('20000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a'),
  ('20000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b');

insert into public.tags (id, user_id, name) values
  ('30000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', 'a-tag'),
  ('30000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', 'b-tag');

insert into public.resource_tags (resource_id, tag_id, user_id) values
  ('10000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a'),
  ('10000000-0000-4000-8000-00000000000b', '30000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b');

insert into public.notes (id, user_id, resource_id, body) values
  ('40000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'A private note'),
  ('40000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b', 'B note');

insert into public.course_modules (id, user_id, resource_id, title) values
  ('50000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'A module'),
  ('50000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b', 'B module');

insert into public.reminders (id, user_id, resource_id, due_at) values
  ('60000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', now() + interval '1 day'),
  ('60000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b', now() + interval '1 day');

insert into public.activity_events (id, user_id, resource_id, event_type) values
  ('70000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'saved'),
  ('70000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b', 'saved');

insert into public.enrichment_jobs (id, user_id, resource_id) values
  ('80000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a'),
  ('80000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b');

insert into public.share_tokens (id, user_id, collection_id, token_hash) values
  ('90000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000a', sha256(convert_to('tok-a', 'UTF8'))),
  ('90000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-00000000000b', sha256(convert_to('tok-b', 'UTF8')));

insert into public.published_profiles (user_id, username, display_name) values
  ('00000000-0000-4000-8000-00000000000a', 'alice', 'Alice'),
  ('00000000-0000-4000-8000-00000000000b', 'bob', 'Bob');

insert into public.published_collections (id, user_id, collection_id, username, visibility, slug, title) values
  ('c0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000a', 'alice', 'unlisted', 'a-shelf', 'A shelf'),
  ('c0000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-00000000000b', 'bob', 'unlisted', 'b-shelf', 'B shelf');

insert into public.published_items (id, user_id, published_collection_id, resource_id, url, title) values
  ('d0000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'https://a.example/1', 'A secret'),
  ('d0000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', 'c0000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b', 'https://b.example/1', 'B title');

create temp table a_before as select * from tests.fingerprint('00000000-0000-4000-8000-00000000000a');

-- ---------------------------------------------------------------------------------------------
-- As user B
-- ---------------------------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000b", "role": "authenticated"}';

select is_empty(
  $$ select table_name from tests.rows_owned_by('00000000-0000-4000-8000-00000000000b') where row_count = 0 $$,
  'positive control: B sees its own rows in every table'
);

-- profiles
select is_empty($$ select 1 from public.profiles where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s profile');
select is(tests.affected($$ update public.profiles set bio = 'pwned' where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s profile');
select throws_ok($$ delete from public.profiles where user_id = '00000000-0000-4000-8000-00000000000a' $$, '42501', null, 'B cannot delete A''s profile');
select throws_ok($$ insert into public.profiles (user_id) values ('00000000-0000-4000-8000-00000000000a') $$, '42501', null, 'B cannot insert a profile for A');

-- notification_preferences
select is_empty($$ select 1 from public.notification_preferences where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s notification preferences');
select is(tests.affected($$ update public.notification_preferences set digest_cadence = 'weekly' where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s notification preferences');
select throws_ok($$ delete from public.notification_preferences where user_id = '00000000-0000-4000-8000-00000000000a' $$, '42501', null, 'B cannot delete A''s notification preferences');
select throws_ok($$ insert into public.notification_preferences (user_id) values ('00000000-0000-4000-8000-00000000000a') $$, '42501', null, 'B cannot insert notification preferences for A');

-- resources
select is_empty($$ select 1 from public.resources where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s resources');
select is(tests.affected($$ update public.resources set title = 'pwned' where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s resources');
select is(tests.affected($$ delete from public.resources where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot delete A''s resources');
select throws_ok(
  $$ insert into public.resources (user_id, url, normalized_url, domain)
     values ('00000000-0000-4000-8000-00000000000a', 'https://evil.example/', 'https://evil.example/', 'evil.example') $$,
  '42501', null, 'B cannot insert resources owned by A'
);

-- collections
select is_empty($$ select 1 from public.collections where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s collections');
select is(tests.affected($$ update public.collections set name = 'pwned' where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s collections');
select is(tests.affected($$ delete from public.collections where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot delete A''s collections');
select throws_ok(
  $$ insert into public.collections (user_id, slug, name) values ('00000000-0000-4000-8000-00000000000a', 'evil', 'Evil') $$,
  '42501', null, 'B cannot insert collections owned by A'
);

-- collection_resources
select is_empty($$ select 1 from public.collection_resources where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s collection memberships');
select is(tests.affected($$ update public.collection_resources set position = 99 where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s collection memberships');
select is(tests.affected($$ delete from public.collection_resources where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot delete A''s collection memberships');
select throws_ok(
  $$ insert into public.collection_resources (collection_id, resource_id, user_id)
     values ('20000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a') $$,
  '42501', null, 'B cannot insert collection memberships owned by A'
);

-- tags
select is_empty($$ select 1 from public.tags where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s tags');
select is(tests.affected($$ update public.tags set name = 'pwned' where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s tags');
select is(tests.affected($$ delete from public.tags where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot delete A''s tags');
select throws_ok(
  $$ insert into public.tags (user_id, name) values ('00000000-0000-4000-8000-00000000000a', 'evil') $$,
  '42501', null, 'B cannot insert tags owned by A'
);

-- resource_tags
select is_empty($$ select 1 from public.resource_tags where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s resource tags');
select is(tests.affected($$ update public.resource_tags set created_at = now() where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s resource tags');
select is(tests.affected($$ delete from public.resource_tags where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot delete A''s resource tags');
select throws_ok(
  $$ insert into public.resource_tags (resource_id, tag_id, user_id)
     values ('10000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a') $$,
  '42501', null, 'B cannot insert resource tags owned by A'
);

-- notes
select is_empty($$ select 1 from public.notes where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s notes');
select is(tests.affected($$ update public.notes set body = 'pwned' where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s notes');
select is(tests.affected($$ delete from public.notes where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot delete A''s notes');
select throws_ok(
  $$ insert into public.notes (user_id, resource_id, body)
     values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'evil') $$,
  '42501', null, 'B cannot insert notes owned by A'
);

-- course_modules
select is_empty($$ select 1 from public.course_modules where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s course modules');
select is(tests.affected($$ update public.course_modules set title = 'pwned' where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s course modules');
select is(tests.affected($$ delete from public.course_modules where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot delete A''s course modules');
select throws_ok(
  $$ insert into public.course_modules (user_id, resource_id, title)
     values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'evil') $$,
  '42501', null, 'B cannot insert course modules owned by A'
);

-- reminders
select is_empty($$ select 1 from public.reminders where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s reminders');
select is(tests.affected($$ update public.reminders set state = 'cancelled' where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s reminders');
select is(tests.affected($$ delete from public.reminders where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot delete A''s reminders');
select throws_ok(
  $$ insert into public.reminders (user_id, resource_id, due_at)
     values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', now()) $$,
  '42501', null, 'B cannot insert reminders owned by A'
);

-- activity_events
select is_empty($$ select 1 from public.activity_events where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s activity');
select throws_ok($$ update public.activity_events set event_type = 'completed' where user_id = '00000000-0000-4000-8000-00000000000a' $$, '42501', null, 'B cannot update A''s activity');
select is(tests.affected($$ delete from public.activity_events where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot delete A''s activity');
select throws_ok(
  $$ insert into public.activity_events (user_id, resource_id, event_type)
     values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a', 'opened') $$,
  '42501', null, 'B cannot insert activity owned by A'
);

-- enrichment_jobs
select is_empty($$ select 1 from public.enrichment_jobs where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s enrichment jobs');
select throws_ok($$ update public.enrichment_jobs set state = 'cancelled' where user_id = '00000000-0000-4000-8000-00000000000a' $$, '42501', null, 'B cannot update A''s enrichment jobs');
select throws_ok($$ delete from public.enrichment_jobs where user_id = '00000000-0000-4000-8000-00000000000a' $$, '42501', null, 'B cannot delete A''s enrichment jobs');
select throws_ok(
  $$ insert into public.enrichment_jobs (user_id, resource_id)
     values ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a') $$,
  '42501', null, 'B cannot enqueue enrichment jobs owned by A'
);

-- share_tokens
select is_empty($$ select 1 from public.share_tokens where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s share tokens');
select is(tests.affected($$ update public.share_tokens set revoked_at = now() where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot revoke A''s share tokens');
select is(tests.affected($$ delete from public.share_tokens where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot delete A''s share tokens');
select throws_ok(
  $$ insert into public.share_tokens (user_id, collection_id, token_hash)
     values ('00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000a', sha256(convert_to('evil', 'UTF8'))) $$,
  '42501', null, 'B cannot insert share tokens owned by A'
);

-- published_profiles (A's profile is public, so B may read it, but never change it)
select results_eq(
  $$ select username, display_name from public.published_profiles where user_id = '00000000-0000-4000-8000-00000000000a' $$,
  $$ values ('alice', 'Alice') $$,
  'B can read A''s public profile card (by design)'
);
select is(tests.affected($$ update public.published_profiles set bio = 'pwned' where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s published profile');
select is(tests.affected($$ delete from public.published_profiles where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot delete A''s published profile');
select throws_ok(
  $$ insert into public.published_profiles (user_id, username) values ('00000000-0000-4000-8000-00000000000a', 'alice') $$,
  '42501', null, 'B cannot publish a profile for A'
);

-- published_collections (A's shelf is unlisted: invisible to B)
select is_empty($$ select 1 from public.published_collections where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read A''s unlisted shelf');
select is(tests.affected($$ update public.published_collections set title = 'pwned' where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s published shelf');
select is(tests.affected($$ delete from public.published_collections where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot unpublish A''s shelf');
select throws_ok(
  $$ insert into public.published_collections (user_id, collection_id, username, visibility, slug, title)
     values ('00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000a', 'alice', 'unlisted', 'evil', 'Evil') $$,
  '42501', null, 'B cannot publish shelves owned by A'
);

-- published_items
select is_empty($$ select 1 from public.published_items where user_id = '00000000-0000-4000-8000-00000000000a' $$, 'B cannot read items on A''s unlisted shelf');
select is(tests.affected($$ update public.published_items set title = 'pwned' where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot update A''s published items');
select is(tests.affected($$ delete from public.published_items where user_id = '00000000-0000-4000-8000-00000000000a' $$), 0, 'B cannot delete A''s published items');
select throws_ok(
  $$ insert into public.published_items (user_id, published_collection_id, url)
     values ('00000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-00000000000a', 'https://evil.example/') $$,
  '42501', null, 'B cannot insert published items owned by A'
);

-- B cannot hand its own rows to A
select throws_ok(
  $$ update public.resources set user_id = '00000000-0000-4000-8000-00000000000a' where id = '10000000-0000-4000-8000-00000000000b' $$,
  '42501', null, 'B cannot reassign its resource to A'
);
select throws_ok(
  $$ update public.collection_resources set user_id = '00000000-0000-4000-8000-00000000000a' where user_id = '00000000-0000-4000-8000-00000000000b' $$,
  '42501', null, 'B cannot reassign its collection memberships to A'
);

-- ---------------------------------------------------------------------------------------------
-- Cross-ownership links: B's own rows pointing at A's parents are rejected by composite FKs.
-- ---------------------------------------------------------------------------------------------

select throws_ok(
  $$ insert into public.collection_resources (collection_id, resource_id)
     values ('20000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000a') $$,
  '23503', null, 'B cannot add A''s resource to its collection'
);
select throws_ok(
  $$ insert into public.collection_resources (collection_id, resource_id)
     values ('20000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000b') $$,
  '23503', null, 'B cannot add its resource to A''s collection'
);
select throws_ok(
  $$ insert into public.resource_tags (resource_id, tag_id)
     values ('10000000-0000-4000-8000-00000000000b', '30000000-0000-4000-8000-00000000000a') $$,
  '23503', null, 'B cannot apply A''s tag'
);
select throws_ok(
  $$ insert into public.resource_tags (resource_id, tag_id)
     values ('10000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-00000000000b') $$,
  '23503', null, 'B cannot tag A''s resource'
);
select throws_ok(
  $$ insert into public.notes (resource_id, body) values ('10000000-0000-4000-8000-00000000000a', 'evil') $$,
  '23503', null, 'B cannot attach a note to A''s resource'
);
select throws_ok(
  $$ insert into public.course_modules (resource_id, title) values ('10000000-0000-4000-8000-00000000000a', 'evil') $$,
  '23503', null, 'B cannot add modules to A''s resource'
);
select throws_ok(
  $$ insert into public.reminders (resource_id, due_at) values ('10000000-0000-4000-8000-00000000000a', now()) $$,
  '23503', null, 'B cannot set a reminder on A''s resource'
);
select throws_ok(
  $$ insert into public.activity_events (resource_id, event_type) values ('10000000-0000-4000-8000-00000000000a', 'opened') $$,
  '23503', null, 'B cannot log activity against A''s resource'
);
select throws_ok(
  $$ insert into public.enrichment_jobs (resource_id) values ('10000000-0000-4000-8000-00000000000a') $$,
  '23503', null, 'B cannot enqueue enrichment for A''s resource'
);
select throws_ok(
  $$ insert into public.share_tokens (collection_id, token_hash)
     values ('20000000-0000-4000-8000-00000000000a', sha256(convert_to('evil', 'UTF8'))) $$,
  '23503', null, 'B cannot mint a share token for A''s collection'
);
select throws_ok(
  $$ insert into public.published_collections (collection_id, username, visibility, slug, title)
     values ('20000000-0000-4000-8000-00000000000a', 'bob', 'unlisted', 'stolen', 'Stolen') $$,
  '23503', null, 'B cannot publish A''s collection'
);
select throws_ok(
  $$ insert into public.published_collections (collection_id, username, visibility, slug, title)
     values ('21000000-0000-4000-8000-00000000000b', 'alice', 'unlisted', 'spoof', 'Spoof') $$,
  '23503', null, 'B cannot publish a shelf under A''s username'
);
select throws_ok(
  $$ update public.published_profiles set username = 'carol' where user_id = '00000000-0000-4000-8000-00000000000b' $$,
  '23503', null, 'B cannot claim another user''s username on its public profile'
);
select throws_ok(
  $$ insert into public.published_items (published_collection_id, resource_id, url)
     values ('c0000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000a', 'https://a.example/1') $$,
  '23503', null, 'B cannot publish A''s resource on its shelf'
);
select throws_ok(
  $$ insert into public.published_items (published_collection_id, url)
     values ('c0000000-0000-4000-8000-00000000000a', 'https://evil.example/') $$,
  '23503', null, 'B cannot add items to A''s published shelf'
);

-- ---------------------------------------------------------------------------------------------
-- Nothing of A's changed
-- ---------------------------------------------------------------------------------------------

reset role;

select is_empty(
  $$ select b.table_name from a_before b
     join tests.fingerprint('00000000-0000-4000-8000-00000000000a') f using (table_name)
     where b.digest is distinct from f.digest $$,
  'every row A owns is unchanged after B''s attempts'
);

select * from finish();
rollback;
