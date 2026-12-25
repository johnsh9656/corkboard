-- Local development seed data. Loaded by `supabase db reset` after migrations.
-- Never put seed data in migrations, and never run this against a hosted project.
--
-- Venues are real and keep their v1 ids (the v1 scrapers reference them).
-- Artists and shows are fictional samples, dated relative to today so the feed
-- always has upcoming shows.

-- Toronto wall-clock time `days` from today, as timestamptz.
create function pg_temp.toronto(days integer, at_time time)
returns timestamptz
language sql
stable
as $$
  select ((((now() at time zone 'America/Toronto')::date + days) + at_time) at time zone 'America/Toronto');
$$;

-- ---------------------------------------------------------------------------
-- Venues
-- ---------------------------------------------------------------------------
-- Coordinates for The Casbah, Absinthe and The Underground are
-- approximate (carried from v1 placeholders); verify before relying on them.

insert into public.venues (id, name, address, latitude, longitude, website_url) values
  ('f35b17ff-ab6a-4e42-9a6c-2688e341e945', 'Mills Hardware', '95 King St E, Hamilton, ON L8N 1A9', 43.255858, -79.866035, 'https://www.millshardware.ca/'),
  ('204cc1c3-e141-4ba1-9e3f-bde3763149d2', 'Corktown Pub', '175 Young St, Hamilton, ON L8N 1V7', 43.249802, -79.864333, null),
  ('22411a86-1b39-442c-8af8-991197838b20', 'Bridgeworks', '200 Caroline St N, Hamilton, ON L8R 0A6', 43.264629, -79.872438, null),
  ('723b7d62-f384-4153-9a55-d24de06caa45', 'McIntyre Performing Arts Centre', '135 Fennell Ave W, Hamilton, ON', 43.23912, -79.885212, null),
  ('0be4dbff-0b61-485a-b605-ff34e00787fa', 'TD Coliseum', '101 York Blvd, Hamilton, ON L8R 3L4', 43.259095, -79.872196, 'https://www.tdcoliseum.com/'),
  ('1154dd33-674e-4494-afac-594968579624', 'FirstOntario Concert Hall', '1 Summers Ln, Hamilton, ON L8P 4S8', 43.256288, -79.871726, 'https://www.tdcoliseum.com/'),
  ('b52b7b75-a4be-45ed-aa21-609d82bb7766', 'The Studio at FirstOntario Concert Hall', '1 Summers Ln, Hamilton, ON L8P 4S8', 43.256288, -79.871726, 'https://www.tdcoliseum.com/'),
  ('3b4785f8-3959-4305-89e6-7627771d94db', 'The Casbah', '306 King St W, Hamilton, ON', 43.2588889, -79.8761111, null),
  ('5ef27839-c949-4f1f-b493-51aa50aa3bb9', 'Absinthe', '32 Hess St S, Hamilton, ON', 43.2555556, -79.8688889, null),
  ('78cc0ef2-f2ec-44e2-819d-228dbc0d5033', 'The Bright Room', '27 Dundurn St N, Hamilton, ON L8R 3C9', 43.2608, -79.8778, null),
  ('e306c22e-95c0-4e20-8a7a-207c3a7cbedd', 'Stonewalls Restobar', '339 York Blvd, Hamilton, ON L8R 2X9', 43.2653, -79.8801, null);

-- ---------------------------------------------------------------------------
-- Genres (v1 list with duplicates merged)
-- ---------------------------------------------------------------------------

insert into public.genres (name, slug) values
  ('Alternative', 'alternative'), ('Ambient', 'ambient'), ('Americana', 'americana'),
  ('Blues', 'blues'), ('Classical', 'classical'), ('Country', 'country'), ('Dance', 'dance'), ('Disco', 'disco'),
  ('Drum & Bass', 'drum-and-bass'), ('Dubstep', 'dubstep'), ('Electronic', 'electronic'),
  ('Emo', 'emo'), ('Experimental', 'experimental'), ('Folk', 'folk'), ('Funk', 'funk'),
  ('Garage Rock', 'garage-rock'), ('Hard Rock', 'hard-rock'), ('Hardcore', 'hardcore'),
  ('Hip-Hop', 'hip-hop'), ('House', 'house'), ('Indie', 'indie'), ('Jazz', 'jazz'),
  ('K-Pop', 'k-pop'), ('Latin', 'latin'), ('Metal', 'metal'), ('Noise', 'noise'),
  ('Pop', 'pop'), ('Psychedelic', 'psychedelic'), ('Punk', 'punk'), ('R&B', 'r-and-b'),
  ('Reggae', 'reggae'), ('Rock', 'rock'), ('Roots Rock', 'roots-rock'),
  ('Shoegaze', 'shoegaze'), ('Singer-Songwriter', 'singer-songwriter'), ('Ska', 'ska'),
  ('Soul', 'soul'), ('Techno', 'techno'), ('Trance', 'trance'), ('World', 'world');

-- ---------------------------------------------------------------------------
-- Sample artists (fictional)
-- ---------------------------------------------------------------------------

insert into public.artists (id, name) values
  ('a0000000-0000-4000-8000-000000000001', 'Night Swimmers'),
  ('a0000000-0000-4000-8000-000000000002', 'Paper Lanterns'),
  ('a0000000-0000-4000-8000-000000000003', 'The Harbour Lights'),
  ('a0000000-0000-4000-8000-000000000004', 'Static Bloom'),
  ('a0000000-0000-4000-8000-000000000005', 'Sarah Kettle Trio'),
  ('a0000000-0000-4000-8000-000000000006', 'Gutter Saints'),
  ('a0000000-0000-4000-8000-000000000007', 'Low Orbit'),
  ('a0000000-0000-4000-8000-000000000008', 'Maple & Iron'),
  ('a0000000-0000-4000-8000-000000000009', 'Northern Arc'),
  ('a0000000-0000-4000-8000-000000000010', 'Fernlight'),
  ('a0000000-0000-4000-8000-000000000011', 'Wren Halloway'),
  ('a0000000-0000-4000-8000-000000000012', 'Velvet Static');

insert into public.artist_genres (artist_id, genre_id)
select a.id, g.id
from (values
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'indie'),
  ('a0000000-0000-4000-8000-000000000002'::uuid, 'indie'),
  ('a0000000-0000-4000-8000-000000000003'::uuid, 'folk'),
  ('a0000000-0000-4000-8000-000000000004'::uuid, 'techno'),
  ('a0000000-0000-4000-8000-000000000005'::uuid, 'jazz'),
  ('a0000000-0000-4000-8000-000000000006'::uuid, 'punk'),
  ('a0000000-0000-4000-8000-000000000007'::uuid, 'punk'),
  ('a0000000-0000-4000-8000-000000000008'::uuid, 'roots-rock'),
  ('a0000000-0000-4000-8000-000000000009'::uuid, 'pop'),
  ('a0000000-0000-4000-8000-000000000010'::uuid, 'house'),
  ('a0000000-0000-4000-8000-000000000011'::uuid, 'singer-songwriter'),
  ('a0000000-0000-4000-8000-000000000012'::uuid, 'shoegaze')
) as v (artist_id, slug)
join public.artists a on a.id = v.artist_id
join public.genres g on g.slug = v.slug;

-- ---------------------------------------------------------------------------
-- Sample shows: tonight through the next week
-- ---------------------------------------------------------------------------

insert into public.events
  (id, venue_id, title, description, starts_at, doors_at, status, source, source_key, ticket_url, price_min, price_max, is_free)
values
  ('e0000000-0000-4000-8000-000000000001', 'f35b17ff-ab6a-4e42-9a6c-2688e341e945',
   'Night Swimmers with Paper Lanterns', 'Two Hamilton indie bands share the bill.',
   pg_temp.toronto(0, '21:00'), pg_temp.toronto(0, '20:00'), 'published', 'admin', null, 'https://example.com/tickets/1', 15, 20, false),
  ('e0000000-0000-4000-8000-000000000002', '204cc1c3-e141-4ba1-9e3f-bde3763149d2',
   'The Harbour Lights', 'Folk on the Corktown stage. No cover.',
   pg_temp.toronto(0, '20:00'), null, 'published', 'admin', null, null, null, null, true),
  ('e0000000-0000-4000-8000-000000000003', '22411a86-1b39-442c-8af8-991197838b20',
   'Static Bloom: All Night Long', 'Techno until close.',
   pg_temp.toronto(0, '22:00'), pg_temp.toronto(0, '21:30'), 'published', 'admin', null, 'https://example.com/tickets/3', 25, 25, false),
  ('e0000000-0000-4000-8000-000000000004', '723b7d62-f384-4153-9a55-d24de06caa45',
   'Sarah Kettle Trio', 'An evening of jazz standards and originals.',
   pg_temp.toronto(1, '19:30'), pg_temp.toronto(1, '19:00'), 'published', 'admin', null, 'https://example.com/tickets/4', 35, 45, false),
  ('e0000000-0000-4000-8000-000000000005', '3b4785f8-3959-4305-89e6-7627771d94db',
   'Gutter Saints, Low Orbit', null,
   pg_temp.toronto(1, '21:00'), pg_temp.toronto(1, '20:30'), 'published', 'admin', null, null, 12, 12, false),
  ('e0000000-0000-4000-8000-000000000006', '204cc1c3-e141-4ba1-9e3f-bde3763149d2',
   'Maple & Iron', 'Roots rock, free entry.',
   pg_temp.toronto(2, '20:00'), null, 'published', 'admin', null, null, null, null, true),
  ('e0000000-0000-4000-8000-000000000007', '0be4dbff-0b61-485a-b605-ff34e00787fa',
   'Northern Arc: Skyline Tour', 'Arena pop with special guests.',
   pg_temp.toronto(3, '19:00'), pg_temp.toronto(3, '18:00'), 'published', 'admin', null, 'https://example.com/tickets/7', 59.50, 129.50, false),
  ('e0000000-0000-4000-8000-000000000008', '5ef27839-c949-4f1f-b493-51aa50aa3bb9',
   'Fernlight (DJ set)', null,
   pg_temp.toronto(4, '21:30'), null, 'published', 'admin', null, null, 10, 10, false),
  ('e0000000-0000-4000-8000-000000000009', '78cc0ef2-f2ec-44e2-819d-228dbc0d5033',
   'Wren Halloway', 'Songs from the new record, solo.',
   pg_temp.toronto(5, '20:00'), pg_temp.toronto(5, '19:30'), 'published', 'admin', null, 'https://example.com/tickets/9', 18, 18, false),
  ('e0000000-0000-4000-8000-000000000010', 'f35b17ff-ab6a-4e42-9a6c-2688e341e945',
   'Velvet Static', 'Cancelled by the band.',
   pg_temp.toronto(6, '20:30'), pg_temp.toronto(6, '19:30'), 'cancelled', 'admin', null, null, 20, 20, false),
  ('e0000000-0000-4000-8000-000000000011', 'e306c22e-95c0-4e20-8a7a-207c3a7cbedd',
   'Hidden test show', 'Hidden: only admins should see this.',
   pg_temp.toronto(2, '21:00'), null, 'hidden', 'admin', null, null, null, null, true);

insert into public.event_artists (event_id, artist_id, billing_order, set_time) values
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 0, pg_temp.toronto(0, '22:00')),
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 1, pg_temp.toronto(0, '21:00')),
  ('e0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003', 0, null),
  ('e0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000004', 0, null),
  ('e0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000005', 0, null),
  ('e0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000006', 0, pg_temp.toronto(1, '22:15')),
  ('e0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000007', 1, pg_temp.toronto(1, '21:15')),
  ('e0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000008', 0, null),
  ('e0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000009', 0, pg_temp.toronto(3, '20:30')),
  ('e0000000-0000-4000-8000-000000000008', 'a0000000-0000-4000-8000-000000000010', 0, null),
  ('e0000000-0000-4000-8000-000000000009', 'a0000000-0000-4000-8000-000000000011', 0, null),
  ('e0000000-0000-4000-8000-000000000010', 'a0000000-0000-4000-8000-000000000012', 0, null),
  ('e0000000-0000-4000-8000-000000000011', 'a0000000-0000-4000-8000-000000000001', 0, null);

insert into public.event_genres (event_id, genre_id)
select v.event_id, g.id
from (values
  ('e0000000-0000-4000-8000-000000000001'::uuid, 'indie'),
  ('e0000000-0000-4000-8000-000000000001'::uuid, 'rock'),
  ('e0000000-0000-4000-8000-000000000002'::uuid, 'folk'),
  ('e0000000-0000-4000-8000-000000000002'::uuid, 'americana'),
  ('e0000000-0000-4000-8000-000000000003'::uuid, 'techno'),
  ('e0000000-0000-4000-8000-000000000003'::uuid, 'electronic'),
  ('e0000000-0000-4000-8000-000000000004'::uuid, 'jazz'),
  ('e0000000-0000-4000-8000-000000000005'::uuid, 'punk'),
  ('e0000000-0000-4000-8000-000000000006'::uuid, 'roots-rock'),
  ('e0000000-0000-4000-8000-000000000007'::uuid, 'pop'),
  ('e0000000-0000-4000-8000-000000000008'::uuid, 'house'),
  ('e0000000-0000-4000-8000-000000000008'::uuid, 'dance'),
  ('e0000000-0000-4000-8000-000000000009'::uuid, 'singer-songwriter'),
  ('e0000000-0000-4000-8000-000000000010'::uuid, 'shoegaze')
) as v (event_id, slug)
join public.genres g on g.slug = v.slug;
