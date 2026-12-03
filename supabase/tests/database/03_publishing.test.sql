-- Public projection, anonymous access, unlisted share tokens and publication consistency.
-- A = ...0a (alice, public profile), B = ...0b (bob, private profile).
-- A's shelves: 2...1 public, 2...2 unlisted, 2...3 private; projections c...1 (public), c...2 (unlisted).
begin;
create extension if not exists pgtap with schema extensions;

select plan(45);

-- ---------------------------------------------------------------------------------------------
-- Fixtures (as postgres)
-- ---------------------------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'b@example.test');

update public.profiles set username = 'alice', profile_visibility = 'public', bio = 'Private draft bio'
where user_id = '00000000-0000-4000-8000-00000000000a';
update public.profiles set username = 'bob'
where user_id = '00000000-0000-4000-8000-00000000000b';

insert into public.resources (id, user_id, url, normalized_url, domain, title, progress, status) values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 'https://one.example/', 'https://one.example/', 'one.example', 'One', 40, 'in_progress'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000a', 'https://two.example/', 'https://two.example/', 'two.example', 'Two', 0, 'saved'),
  ('10000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-00000000000a', 'https://three.example/', 'https://three.example/', 'three.example', 'Three', 0, 'saved'),
  ('10000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', 'https://b.example/', 'https://b.example/', 'b.example', 'B', 0, 'saved');

insert into public.notes (user_id, resource_id, body) values
  ('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-000000000001', 'Never public');

insert into public.collections (id, user_id, slug, name, visibility) values
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 'public-shelf', 'Public shelf', 'public'),
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000a', 'unlisted-shelf', 'Unlisted shelf', 'unlisted'),
  ('20000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-00000000000a', 'private-shelf', 'Private shelf', 'private'),
  ('20000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b', 'b-shelf', 'B shelf', 'private');

insert into public.published_profiles (user_id, username, display_name, bio) values
  ('00000000-0000-4000-8000-00000000000a', 'alice', 'Alice', 'Curious');

insert into public.published_collections (id, user_id, collection_id, username, visibility, slug, title) values
  ('c0000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001', 'alice', 'public', 'public-shelf', 'Public shelf'),
  ('c0000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000002', 'alice', 'unlisted', 'unlisted-shelf', 'Unlisted shelf');

insert into public.published_items (id, user_id, published_collection_id, resource_id, url, title, position) values
  ('d0000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'https://one.example/', 'One', 0),
  ('d0000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'https://two.example/', 'Two', 1),
  ('d0000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-00000000000a', 'c0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003', 'https://three.example/', 'Three', 0);

insert into public.share_tokens (id, user_id, collection_id, token_hash) values
  ('90000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000002', sha256(convert_to('unlisted-token', 'UTF8')));

-- ---------------------------------------------------------------------------------------------
-- The projection carries only opt-in fields: no notes, tags, progress, status, reminders,
-- activity, email or time zone.
-- ---------------------------------------------------------------------------------------------

select columns_are(
  'public', 'published_profiles',
  array['user_id', 'username', 'visibility', 'display_name', 'avatar_url', 'bio', 'published_at', 'updated_at'],
  'published_profiles exposes only public profile fields'
);
select columns_are(
  'public', 'published_collections',
  array['id', 'user_id', 'collection_id', 'username', 'visibility', 'slug', 'title', 'description', 'color', 'icon', 'cover_url', 'published_at', 'updated_at'],
  'published_collections exposes only shelf header fields'
);
select columns_are(
  'public', 'published_items',
  array['id', 'user_id', 'published_collection_id', 'resource_id', 'url', 'title', 'description', 'site_name', 'thumbnail_url', 'content_type', 'position', 'created_at', 'updated_at'],
  'published_items exposes only selected resource fields'
);

-- ---------------------------------------------------------------------------------------------
-- Anonymous visitor
-- ---------------------------------------------------------------------------------------------

set local role anon;
set local request.jwt.claims to '{"role": "anon"}';

select results_eq(
  $$ select username, display_name, bio from public.published_profiles $$,
  $$ values ('alice', 'Alice', 'Curious') $$,
  'anon sees the public profile card with its published bio only'
);
select results_eq(
  $$ select id from public.published_collections $$,
  $$ values ('c0000000-0000-4000-8000-000000000001'::uuid) $$,
  'anon sees only the public shelf, not the unlisted one'
);
select results_eq(
  $$ select id from public.published_items order by position $$,
  $$ values ('d0000000-0000-4000-8000-000000000001'::uuid), ('d0000000-0000-4000-8000-000000000002'::uuid) $$,
  'anon sees only items on the public shelf'
);
select results_eq(
  $$ select title from public.published_collections where username = 'alice' and slug = 'public-shelf' $$,
  $$ values ('Public shelf') $$,
  'anon can resolve /u/alice/public-shelf'
);
select is_empty(
  $$ select 1 from public.published_collections where username = 'alice' and slug = 'unlisted-shelf' $$,
  'anon cannot resolve an unlisted shelf by username and slug'
);

select throws_ok($$ select 1 from public.profiles $$, '42501', null, 'anon cannot read profiles');
select throws_ok($$ select 1 from public.notification_preferences $$, '42501', null, 'anon cannot read notification preferences');
select throws_ok($$ select 1 from public.resources $$, '42501', null, 'anon cannot read resources');
select throws_ok($$ select 1 from public.collections $$, '42501', null, 'anon cannot read collections');
select throws_ok($$ select 1 from public.collection_resources $$, '42501', null, 'anon cannot read collection memberships');
select throws_ok($$ select 1 from public.tags $$, '42501', null, 'anon cannot read tags');
select throws_ok($$ select 1 from public.resource_tags $$, '42501', null, 'anon cannot read resource tags');
select throws_ok($$ select 1 from public.notes $$, '42501', null, 'anon cannot read notes');
select throws_ok($$ select 1 from public.course_modules $$, '42501', null, 'anon cannot read course modules');
select throws_ok($$ select 1 from public.reminders $$, '42501', null, 'anon cannot read reminders');
select throws_ok($$ select 1 from public.activity_events $$, '42501', null, 'anon cannot read activity');
select throws_ok($$ select 1 from public.enrichment_jobs $$, '42501', null, 'anon cannot read enrichment jobs');
select throws_ok($$ select 1 from public.share_tokens $$, '42501', null, 'anon cannot read share tokens');

select throws_ok(
  $$ insert into public.published_collections (user_id, collection_id, username, visibility, slug, title)
     values ('00000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000003', 'alice', 'public', 'x', 'X') $$,
  '42501', null, 'anon cannot publish'
);
select throws_ok($$ update public.published_items set title = 'pwned' $$, '42501', null, 'anon cannot edit published items');
select throws_ok($$ delete from public.published_profiles $$, '42501', null, 'anon cannot delete profile cards');

reset role;

-- ---------------------------------------------------------------------------------------------
-- Another signed-in user sees public shelves only
-- ---------------------------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000b", "role": "authenticated"}';

select results_eq(
  $$ select id from public.published_collections $$,
  $$ values ('c0000000-0000-4000-8000-000000000001'::uuid) $$,
  'B sees A''s public shelf but not the unlisted one'
);
select results_eq(
  $$ select id from public.published_items order by position $$,
  $$ values ('d0000000-0000-4000-8000-000000000001'::uuid), ('d0000000-0000-4000-8000-000000000002'::uuid) $$,
  'B sees only items on A''s public shelf'
);
select is_empty($$ select 1 from public.share_tokens $$, 'B cannot see A''s share tokens');
select throws_ok(
  $$ insert into public.published_profiles (username) values ('bob') $$,
  '23503', null, 'a private profile cannot be published'
);

-- ---------------------------------------------------------------------------------------------
-- Owner view and publication guards (as A)
-- ---------------------------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select results_eq(
  $$ select id from public.published_collections order by id $$,
  $$ values ('c0000000-0000-4000-8000-000000000001'::uuid), ('c0000000-0000-4000-8000-000000000002'::uuid) $$,
  'owner sees both of their published shelves'
);
select throws_ok(
  $$ insert into public.published_collections (collection_id, username, visibility, slug, title)
     values ('20000000-0000-4000-8000-000000000003', 'alice', 'public', 'private-shelf', 'Leak') $$,
  '23503', null, 'a private collection cannot be published as public'
);
select throws_ok(
  $$ insert into public.published_collections (collection_id, username, visibility, slug, title)
     values ('20000000-0000-4000-8000-000000000003', 'alice', 'private', 'private-shelf', 'Leak') $$,
  '23514', null, 'the projection never holds private shelves'
);
select throws_ok(
  $$ insert into public.published_collections (collection_id, username, visibility, slug, title)
     values ('20000000-0000-4000-8000-000000000002', 'alice', 'public', 'unlisted-shelf-2', 'Leak') $$,
  '23505', null, 'a collection has at most one projection'
);

-- ---------------------------------------------------------------------------------------------
-- Unlisted access: server-side token validation against the stored hash (service role)
-- ---------------------------------------------------------------------------------------------

reset role;
set local role service_role;

select results_eq(
  $$ select pc.id from public.share_tokens st
     join public.published_collections pc on pc.user_id = st.user_id and pc.collection_id = st.collection_id
     where st.token_hash = sha256(convert_to('unlisted-token', 'UTF8'))
       and st.revoked_at is null and (st.expires_at is null or st.expires_at > now()) $$,
  $$ values ('c0000000-0000-4000-8000-000000000002'::uuid) $$,
  'a valid share token resolves the unlisted shelf server-side'
);
select is_empty(
  $$ select 1 from public.share_tokens where token_hash = sha256(convert_to('guess', 'UTF8')) $$,
  'a wrong token resolves nothing'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
update public.share_tokens set revoked_at = now() where id = '90000000-0000-4000-8000-000000000002';
reset role;
set local role service_role;

select is_empty(
  $$ select 1 from public.share_tokens st
     where st.token_hash = sha256(convert_to('unlisted-token', 'UTF8'))
       and st.revoked_at is null and (st.expires_at is null or st.expires_at > now()) $$,
  'a revoked share token stops resolving immediately'
);

reset role;

-- ---------------------------------------------------------------------------------------------
-- Visibility changes propagate to the projection in the same statement (as A)
-- ---------------------------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
update public.collections set visibility = 'unlisted' where id = '20000000-0000-4000-8000-000000000001';
reset role;

select results_eq(
  $$ select visibility::text from public.published_collections where id = 'c0000000-0000-4000-8000-000000000001' $$,
  $$ values ('unlisted') $$,
  'public -> unlisted cascades to the projection'
);

set local role anon;
set local request.jwt.claims to '{"role": "anon"}';
select is_empty($$ select 1 from public.published_collections $$, 'anon loses the shelf as soon as it is unlisted');
select is_empty($$ select 1 from public.published_items $$, 'anon loses the shelf''s items as soon as it is unlisted');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
update public.collections set visibility = 'private' where id = '20000000-0000-4000-8000-000000000002';
reset role;

select is_empty(
  $$ select 1 from public.published_collections where collection_id = '20000000-0000-4000-8000-000000000002' $$,
  'making a collection private deletes its projection'
);
select is_empty(
  $$ select 1 from public.published_items where published_collection_id = 'c0000000-0000-4000-8000-000000000002' $$,
  'making a collection private deletes its published items'
);

-- Username changes follow the profile; resource deletion removes published items.
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
update public.profiles set username = 'alice2' where user_id = '00000000-0000-4000-8000-00000000000a';
delete from public.resources where id = '10000000-0000-4000-8000-000000000001';
reset role;

select results_eq(
  $$ select username from public.published_profiles where user_id = '00000000-0000-4000-8000-00000000000a' $$,
  $$ values ('alice2') $$,
  'a username change cascades to the profile card'
);
select results_eq(
  $$ select distinct username from public.published_collections where user_id = '00000000-0000-4000-8000-00000000000a' $$,
  $$ values ('alice2') $$,
  'a username change cascades to published shelves'
);
select is_empty(
  $$ select 1 from public.published_items where resource_id = '10000000-0000-4000-8000-000000000001' $$,
  'deleting a resource removes it from published shelves'
);

-- Making the profile private removes the profile card.
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
update public.profiles set profile_visibility = 'private' where user_id = '00000000-0000-4000-8000-00000000000a';
reset role;

select is_empty(
  $$ select 1 from public.published_profiles where user_id = '00000000-0000-4000-8000-00000000000a' $$,
  'making a profile private deletes its profile card'
);

set local role anon;
set local request.jwt.claims to '{"role": "anon"}';
select is_empty($$ select 1 from public.published_profiles $$, 'anon no longer sees the profile card');
reset role;

select * from finish();
rollback;
