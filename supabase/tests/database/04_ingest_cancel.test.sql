-- ingest_cancel_missing (shows that vanish from a venue's listings) and the artist_lookups cache.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into public.venues (id, name) values ('88888888-8888-4888-8888-888888888888', 'Cancel Test Venue');

-- Permissions -----------------------------------------------------------------
set local role anon;
select throws_ok(
  $$ select public.ingest_cancel_missing('88888888-8888-4888-8888-888888888888', '{}') $$,
  '42501', null,
  'anon cannot call ingest_cancel_missing'
);
reset role;
set local role authenticated;
select throws_ok(
  $$ select public.ingest_cancel_missing('88888888-8888-4888-8888-888888888888', '{}') $$,
  '42501', null,
  'signed-in users cannot call ingest_cancel_missing'
);
reset role;

-- As the service role -----------------------------------------------------------
set local role service_role;

-- Four upcoming published shows, one hidden by an admin, one already past.
select public.ingest_upsert_show('88888888-8888-4888-8888-888888888888',
  jsonb_build_object('source_key', k, 'title', 'Show ' || k, 'starts_at', now() + interval '10 days'))
from unnest(array['k1', 'k2', 'k3', 'k4', 'k5']) as k;
select public.ingest_upsert_show('88888888-8888-4888-8888-888888888888',
  jsonb_build_object('source_key', 'k6', 'title', 'Past show', 'starts_at', now() - interval '1 day'));
update public.events set status = 'hidden' where source_key = 'k5';

select is(
  public.ingest_cancel_missing('88888888-8888-4888-8888-888888888888', array['k1', 'k2', 'k3']),
  1,
  'one upcoming show missing from the scrape is cancelled'
);

select results_eq(
  $$ select source_key, status::text from public.events
     where venue_id = '88888888-8888-4888-8888-888888888888' order by source_key $$,
  $$ values ('k1', 'published'), ('k2', 'published'), ('k3', 'published'),
            ('k4', 'cancelled'), ('k5', 'hidden'), ('k6', 'published') $$,
  'only the missing upcoming published show changes (hidden and past shows are left alone)'
);

select is(
  public.ingest_cancel_missing('88888888-8888-4888-8888-888888888888', array['k1', 'k2', 'k3']),
  0,
  'running it again cancels nothing more'
);

select public.ingest_upsert_show('88888888-8888-4888-8888-888888888888',
  jsonb_build_object('source_key', 'k4', 'title', 'Show k4', 'starts_at',
    (select starts_at from public.events where source_key = 'k4')));
select is(
  (select status::text from public.events where source_key = 'k4'),
  'published',
  'a cancelled show that reappears is published again'
);

select throws_like(
  $$ select public.ingest_cancel_missing('88888888-8888-4888-8888-888888888888', array['k1']) $$,
  '%not cancelling%',
  'refuses when most upcoming shows are missing (likely a broken scraper)'
);

select is(
  (select count(*)::int from public.events
   where venue_id = '88888888-8888-4888-8888-888888888888' and status = 'cancelled'),
  0,
  'the refused call changed nothing'
);

insert into public.artist_lookups (name_key, genre) values ('night swimmers', 'Alternative');
reset role;

-- artist_lookups: scraper-only data, readable by admins -------------------------
set local role anon;
select throws_ok(
  $$ select * from public.artist_lookups $$,
  '42501', null,
  'anon cannot read artist lookups'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);
select is_empty($$ select * from public.artist_lookups $$, 'signed-in users see no artist lookups');
select throws_ok(
  $$ insert into public.artist_lookups (name_key) values ('x') $$,
  '42501', null,
  'signed-in users cannot write artist lookups'
);
select set_config('request.jwt.claims', '{"sub": "33333333-3333-4333-8333-333333333333", "role": "authenticated", "app_metadata": {"role": "admin"}}', true);
select is(
  (select genre from public.artist_lookups where name_key = 'night swimmers'),
  'Alternative',
  'admins can read artist lookups'
);
reset role;

select * from finish();
rollback;
