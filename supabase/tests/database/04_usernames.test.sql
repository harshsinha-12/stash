-- Stage 1b usernames: reserved names and the availability check used by onboarding.
-- Users: A = ...0a (alice, onboarded), B = ...0b (no username yet).
begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@example.test'),
  ('00000000-0000-4000-8000-00000000000b', 'b@example.test');

update public.profiles set username = 'alice', onboarded_at = now()
where user_id = '00000000-0000-4000-8000-00000000000a';

-- ---------------------------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------------------------

select ok(
  has_function_privilege('authenticated', 'public.username_status(text)', 'execute'),
  'authenticated can call username_status'
);

select ok(
  not has_function_privilege('anon', 'public.username_status(text)', 'execute'),
  'anon cannot call username_status'
);

select is(
  (select p.provolatile::text from pg_proc p where p.oid = 'public.username_status(text)'::regprocedure),
  's',
  'username_status is STABLE'
);

select ok(
  not has_function_privilege('authenticated', 'private.is_reserved_username(text)', 'execute'),
  'API roles cannot call the reserved-name helper directly'
);

-- ---------------------------------------------------------------------------------------------
-- Availability as user B
-- ---------------------------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
-- The setup above fired the profile triggers as a superuser. Drop cached plans so the trigger
-- functions are planned again as `authenticated`, the way the Data API calls them.
discard plans;

select is(public.username_status('fresh_name'), 'available', 'an unused name is available');
select is(public.username_status('alice'), 'taken', 'another user''s name is taken');
select is(public.username_status('admin'), 'reserved', 'route and staff names are reserved');
select is(public.username_status('dashboard'), 'reserved', 'app route names are reserved');
select is(public.username_status('stash'), 'reserved', 'the brand name is reserved');
select is(public.username_status('Alice'), 'invalid', 'uppercase is invalid (usernames are lowercase)');
select is(public.username_status('ab'), 'invalid', 'names shorter than 3 characters are invalid');
select is(public.username_status('-leading'), 'invalid', 'names must start with a letter or digit');
select is(public.username_status(repeat('a', 31)), 'invalid', 'names longer than 30 characters are invalid');
select is(public.username_status(null), 'invalid', 'null is invalid');

select is_empty(
  $$ select 1 from public.profiles where username = 'alice' $$,
  'B still cannot read A''s profile row directly'
);

select throws_ok(
  $$ update public.profiles set username = 'settings' where user_id = '00000000-0000-4000-8000-00000000000b' $$,
  '23514', null,
  'B cannot take a reserved name by writing the profile directly'
);

select throws_ok(
  $$ update public.profiles set username = 'alice' where user_id = '00000000-0000-4000-8000-00000000000b' $$,
  '23505', null,
  'B cannot take A''s username'
);

select lives_ok(
  $$ update public.profiles set username = 'bob', timezone = 'Asia/Kolkata', onboarded_at = now()
     where user_id = '00000000-0000-4000-8000-00000000000b' $$,
  'B can complete onboarding with an available name and a valid time zone'
);

select is(public.username_status('bob'), 'current', 'a name the caller already holds is reported as current');

-- ---------------------------------------------------------------------------------------------
-- Availability as user A and anonymously
-- ---------------------------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "00000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select is(public.username_status('bob'), 'taken', 'A sees B''s new name as taken');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"role": "authenticated"}';

select throws_ok(
  $$ select public.username_status('anything') $$,
  '42501', null,
  'a caller without a user id is refused'
);

reset role;

-- A row that predates the reserved list keeps working; only changes to the username are checked.
alter table public.profiles disable trigger profiles_validate;
update public.profiles set username = 'welcome' where user_id = '00000000-0000-4000-8000-00000000000a';
alter table public.profiles enable trigger profiles_validate;

select lives_ok(
  $$ update public.profiles set timezone = 'Europe/Berlin' where user_id = '00000000-0000-4000-8000-00000000000a' $$,
  'updating other columns does not re-check an existing username'
);

select * from finish();
rollback;
