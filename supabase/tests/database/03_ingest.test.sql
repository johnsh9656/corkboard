-- ingest_upsert_show: permissions, idempotency, updates, lineups, genres, hidden shows.
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

insert into public.venues (id, name) values ('77777777-7777-4777-8777-777777777777', 'Ingest Test Venue');
insert into public.genres (name, slug) values ('Test Rock', 'test-rock'), ('Test Folk', 'test-folk');

-- Permissions -----------------------------------------------------------------
set local role anon;
select throws_ok(
  $$ select public.ingest_upsert_show('77777777-7777-4777-8777-777777777777', '{"source_key": "x", "title": "x", "starts_at": "2030-01-01T01:00:00Z"}') $$,
  '42501', null,
  'anon cannot call ingest_upsert_show'
);
reset role;
set local role authenticated;
select throws_ok(
  $$ select public.ingest_upsert_show('77777777-7777-4777-8777-777777777777', '{"source_key": "x", "title": "x", "starts_at": "2030-01-01T01:00:00Z"}') $$,
  '42501', null,
  'signed-in users cannot call ingest_upsert_show'
);
reset role;

-- As the service role (what the scrapers use) -----------------------------------
set local role service_role;

select is(
  public.ingest_upsert_show('77777777-7777-4777-8777-777777777777', $j${
    "source_key": "2030-01-01:night-swimmers", "title": "Night Swimmers",
    "starts_at": "2030-01-02T01:00:00Z", "doors_at": "2030-01-02T00:00:00Z",
    "price_min": 20, "price_max": 25, "ticket_url": "https://example.com/t/1",
    "artists": ["Night Swimmers", "Paper Lanterns"], "genres": ["test-rock", "no-such-genre"]
  }$j$::jsonb),
  'inserted',
  'a new show is inserted'
);

select is(
  public.ingest_upsert_show('77777777-7777-4777-8777-777777777777', $j${
    "source_key": "2030-01-01:night-swimmers", "title": "Night Swimmers",
    "starts_at": "2030-01-02T01:00:00Z", "doors_at": "2030-01-02T00:00:00Z",
    "price_min": 20, "price_max": 25, "ticket_url": "https://example.com/t/1",
    "artists": ["Night Swimmers", "Paper Lanterns"], "genres": ["test-rock", "no-such-genre"]
  }$j$::jsonb),
  'unchanged',
  'the same show again changes nothing'
);

select results_eq(
  $$ select a.name, ea.billing_order::int
     from public.event_artists ea join public.artists a on a.id = ea.artist_id
     join public.events e on e.id = ea.event_id
     where e.source_key = '2030-01-01:night-swimmers' order by ea.billing_order $$,
  $$ values ('Night Swimmers'::text, 0), ('Paper Lanterns'::text, 1) $$,
  'the lineup is stored in billing order'
);

select results_eq(
  $$ select g.slug from public.event_genres eg join public.genres g on g.id = eg.genre_id
     join public.events e on e.id = eg.event_id where e.source_key = '2030-01-01:night-swimmers' $$,
  $$ values ('test-rock'::text) $$,
  'known genre slugs are attached and unknown ones ignored'
);

select is(
  (select source::text from public.events where source_key = '2030-01-01:night-swimmers'),
  'scraper',
  'scraped shows are marked source = scraper'
);

select is(
  public.ingest_upsert_show('77777777-7777-4777-8777-777777777777', $j${
    "source_key": "2030-01-01:night-swimmers", "title": "Night Swimmers",
    "starts_at": "2030-01-02T01:00:00Z", "doors_at": "2030-01-02T00:00:00Z",
    "price_min": 22, "price_max": 25, "ticket_url": "https://example.com/t/1",
    "artists": ["night swimmers", "Paper Lanterns", "Low Orbit"], "genres": ["test-rock", "test-folk"]
  }$j$::jsonb),
  'updated',
  'a changed price, lineup or genre updates the show'
);

select is(
  (select count(*)::int from public.artists where lower(name) = 'night swimmers'),
  1,
  'artists are matched case-insensitively, not duplicated'
);

select is(
  (select count(*)::int from public.event_artists ea join public.events e on e.id = ea.event_id
   where e.source_key = '2030-01-01:night-swimmers'),
  3,
  'the lineup is replaced on update'
);

select is(
  (select price_min from public.events where source_key = '2030-01-01:night-swimmers'),
  22.00::numeric,
  'updated fields are written'
);

-- Hidden by an admin: stays hidden; cancelled at source: becomes cancelled.
update public.events set status = 'hidden' where source_key = '2030-01-01:night-swimmers';
select public.ingest_upsert_show('77777777-7777-4777-8777-777777777777', $j${
  "source_key": "2030-01-01:night-swimmers", "title": "Night Swimmers (new date)",
  "starts_at": "2030-01-02T01:00:00Z", "artists": ["Night Swimmers"]
}$j$::jsonb);
select is(
  (select status::text from public.events where source_key = '2030-01-01:night-swimmers'),
  'hidden',
  'a show hidden by an admin stays hidden when re-scraped'
);

select public.ingest_upsert_show('77777777-7777-4777-8777-777777777777', $j${
  "source_key": "2030-02-01:other", "title": "Other show", "starts_at": "2030-02-02T01:00:00Z", "cancelled": true
}$j$::jsonb);
select is(
  (select status::text from public.events where source_key = '2030-02-01:other'),
  'cancelled',
  'a show cancelled at the source is stored as cancelled'
);

select throws_like(
  $$ select public.ingest_upsert_show('77777777-7777-4777-8777-777777777777', '{"title": "No key", "starts_at": "2030-01-01T01:00:00Z"}') $$,
  '%source_key is required%',
  'a show without a source_key is rejected'
);

reset role;
select * from finish();
rollback;
