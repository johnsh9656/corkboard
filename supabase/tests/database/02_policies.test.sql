-- RLS policies, exercised as anon, two ordinary users (A and B) and an admin.
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

-- Fixtures (as postgres, bypassing RLS) ---------------------------------------
-- A = 1111…, B = 2222…, admin = 3333…; venue 5555…; published event 6666…01,
-- hidden event 6666…02.

insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'a@example.com'),
  ('22222222-2222-4222-8222-222222222222', 'b@example.com'),
  ('33333333-3333-4333-8333-333333333333', 'admin@example.com');

insert into public.venues (id, name) values ('55555555-5555-4555-8555-555555555555', 'Test Venue');

insert into public.events (id, venue_id, title, starts_at, status, source) values
  ('66666666-6666-4666-8666-000000000001', '55555555-5555-4555-8555-555555555555', 'Published show', now() + interval '1 day', 'published', 'admin'),
  ('66666666-6666-4666-8666-000000000002', '55555555-5555-4555-8555-555555555555', 'Hidden show', now() + interval '1 day', 'hidden', 'admin');

insert into public.saves (user_id, event_id)
values ('22222222-2222-4222-8222-222222222222', '66666666-6666-4666-8666-000000000001');

insert into public.submissions (user_id, title, starts_at, venue_id)
values ('22222222-2222-4222-8222-222222222222', 'B submission', now() + interval '2 days', '55555555-5555-4555-8555-555555555555');

insert into public.scrape_runs (scraper, found) values ('test', 3);

-- Anonymous visitor ------------------------------------------------------------
set local role anon;

select is(
  (select count(*)::int from public.events where venue_id = '55555555-5555-4555-8555-555555555555'),
  1,
  'anon sees published events but not hidden ones'
);
select is(
  (select count(*)::int from public.venues where id = '55555555-5555-4555-8555-555555555555'),
  1,
  'anon can read venues'
);
select throws_ok(
  $$ insert into public.venues (name) values ('Sneaky venue') $$,
  '42501', null,
  'anon cannot create venues'
);
select is_empty($$ select id from public.profiles $$, 'anon cannot read profiles');
select throws_ok(
  $$ insert into public.saves (user_id, event_id) values ('11111111-1111-4111-8111-111111111111', '66666666-6666-4666-8666-000000000001') $$,
  '42501', null,
  'anon cannot save shows'
);

-- User A -----------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.profiles), 1, 'a user sees only their own profile');
select lives_ok(
  $$ insert into public.saves (user_id, event_id) values ('11111111-1111-4111-8111-111111111111', '66666666-6666-4666-8666-000000000001') $$,
  'a user can save a show'
);
select throws_ok(
  $$ insert into public.saves (user_id, event_id) values ('22222222-2222-4222-8222-222222222222', '66666666-6666-4666-8666-000000000002') $$,
  '42501', null,
  'a user cannot save on behalf of someone else'
);
select is(
  (select count(*)::int from public.saves where user_id = '22222222-2222-4222-8222-222222222222'),
  0,
  'a user cannot see other users'' saves'
);
select results_eq(
  $$ with u as (update public.profiles set display_name = 'hacked' where id = '22222222-2222-4222-8222-222222222222' returning 1) select count(*)::int from u $$,
  $$ values (0) $$,
  'a user cannot update someone else''s profile'
);
select results_eq(
  $$ with u as (update public.profiles set display_name = 'Me' where id = '11111111-1111-4111-8111-111111111111' returning 1) select count(*)::int from u $$,
  $$ values (1) $$,
  'a user can update their own profile'
);
select throws_ok(
  $$ insert into public.events (venue_id, title, starts_at, source) values ('55555555-5555-4555-8555-555555555555', 'Fake show', now(), 'admin') $$,
  '42501', null,
  'a user cannot create events'
);
select results_eq(
  $$ with u as (update public.events set title = 'Defaced' where id = '66666666-6666-4666-8666-000000000001' returning 1) select count(*)::int from u $$,
  $$ values (0) $$,
  'a user cannot edit events'
);
select is(
  (select count(*)::int from public.events where id = '66666666-6666-4666-8666-000000000002'),
  0,
  'a user cannot see hidden events'
);
select lives_ok(
  $$ insert into public.submissions (user_id, title, starts_at, venue_id) values ('11111111-1111-4111-8111-111111111111', 'My show', now() + interval '3 days', '55555555-5555-4555-8555-555555555555') $$,
  'a user can submit a show for review'
);
select throws_ok(
  $$ insert into public.submissions (user_id, title, starts_at, venue_id, status) values ('11111111-1111-4111-8111-111111111111', 'Pre-approved', now() + interval '3 days', '55555555-5555-4555-8555-555555555555', 'approved') $$,
  '42501', null,
  'a user cannot submit an already-approved show'
);
select is(
  (select count(*)::int from public.submissions where user_id = '22222222-2222-4222-8222-222222222222'),
  0,
  'a user cannot see other users'' submissions'
);
select results_eq(
  $$ with u as (update public.submissions set status = 'approved' where user_id = '11111111-1111-4111-8111-111111111111' returning 1) select count(*)::int from u $$,
  $$ values (0) $$,
  'a user cannot approve their own submission'
);
select is_empty($$ select id from public.scrape_runs $$, 'a user cannot read scrape runs');
select throws_ok(
  $$ insert into public.push_tokens (user_id, token, platform) values ('22222222-2222-4222-8222-222222222222', 'ExponentPushToken[x]', 'android') $$,
  '42501', null,
  'a user cannot register a push token for someone else'
);

-- Admin ------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claims', '{"sub": "33333333-3333-4333-8333-333333333333", "role": "authenticated", "app_metadata": {"role": "admin"}}', true);
set local role authenticated;

select is(
  (select count(*)::int from public.events where id = '66666666-6666-4666-8666-000000000002'),
  1,
  'an admin can see hidden events'
);
select lives_ok(
  $$ insert into public.events (venue_id, title, starts_at, source) values ('55555555-5555-4555-8555-555555555555', 'Admin show', now() + interval '5 days', 'admin') $$,
  'an admin can create events'
);
select results_eq(
  $$ with u as (update public.submissions set status = 'approved', reviewed_at = now() where user_id = '22222222-2222-4222-8222-222222222222' returning 1) select count(*)::int from u $$,
  $$ values (1) $$,
  'an admin can moderate submissions'
);
select is((select count(*)::int from public.scrape_runs), 1, 'an admin can read scrape runs');

reset role;
select * from finish();
rollback;
