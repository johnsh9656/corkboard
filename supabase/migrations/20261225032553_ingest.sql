-- Ingest support for the scrapers (packages/ingest), all service-role only:
--   * events.flyer_source_url: the venue's original image URL
--   * ingest_upsert_show(): one idempotent write path for a scraped show
--   * ingest_cancel_missing(): cancel upcoming shows that disappeared from a venue's listings
--   * artist_lookups: cache of music-catalogue lookups (genre, or "this is a comedian")

-- The venue's original flyer/image URL. The app shouldn't hotlink it long-term: the
-- flyer pipeline downloads it into Storage (flyer_path) and uses this to skip unchanged images.
alter table public.events add column flyer_source_url text;

-- Inserts or updates one scraped show (event + lineup + genres) for a venue, keyed by
-- (venue_id, source_key). Returns 'inserted', 'updated' or 'unchanged', so running the
-- same scrape twice changes nothing. A show an admin has hidden stays hidden.
--
-- p_show keys: source_key (required), title (required), starts_at (required, ISO 8601),
-- doors_at, ends_at, description, ticket_url, source_url, flyer_source_url, price_min,
-- price_max, is_free, cancelled (boolean), artists (names, headliner first), genres (slugs).
--
-- Only the service role (scrapers) may call it.
create function public.ingest_upsert_show(p_venue_id uuid, p_show jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_key          text := nullif(trim(p_show ->> 'source_key'), '');
  v_title        text := nullif(trim(p_show ->> 'title'), '');
  v_starts_at    timestamptz := (p_show ->> 'starts_at')::timestamptz;
  v_doors_at     timestamptz := (p_show ->> 'doors_at')::timestamptz;
  v_ends_at      timestamptz := (p_show ->> 'ends_at')::timestamptz;
  v_description  text := nullif(trim(p_show ->> 'description'), '');
  v_ticket_url   text := nullif(trim(p_show ->> 'ticket_url'), '');
  v_source_url   text := nullif(trim(p_show ->> 'source_url'), '');
  v_flyer_url    text := nullif(trim(p_show ->> 'flyer_source_url'), '');
  v_price_min    numeric(8, 2) := (p_show ->> 'price_min')::numeric;
  v_price_max    numeric(8, 2) := (p_show ->> 'price_max')::numeric;
  v_is_free      boolean := coalesce((p_show ->> 'is_free')::boolean, false);
  v_cancelled    boolean := coalesce((p_show ->> 'cancelled')::boolean, false);
  v_existing     public.events%rowtype;
  v_status       public.event_status;
  v_event_id     uuid;
  v_artist_ids   uuid[] := '{}';
  v_old_artists  uuid[];
  v_genre_ids    uuid[];
  v_old_genres   uuid[];
  v_name         text;
  v_artist_id    uuid;
begin
  if v_key is null then
    raise exception 'ingest_upsert_show: source_key is required';
  end if;
  if v_title is null or v_starts_at is null then
    raise exception 'ingest_upsert_show: title and starts_at are required (source_key %)', v_key;
  end if;

  -- Artists in billing order, matched case-insensitively or created.
  for v_name in
    select trim(a.name)
    from jsonb_array_elements_text(coalesce(p_show -> 'artists', '[]'::jsonb)) with ordinality as a (name, ord)
    where length(trim(a.name)) > 0
    order by a.ord
  loop
    insert into public.artists (name) values (v_name)
    on conflict ((lower(trim(name)))) do nothing;
    select id into v_artist_id from public.artists where lower(trim(name)) = lower(v_name);
    if v_artist_id <> all (v_artist_ids) then
      v_artist_ids := v_artist_ids || v_artist_id;
    end if;
  end loop;

  -- Genres by slug; unknown slugs are ignored.
  select coalesce(array_agg(g.id order by g.id), '{}')
  into v_genre_ids
  from public.genres g
  where g.slug in (select jsonb_array_elements_text(coalesce(p_show -> 'genres', '[]'::jsonb)));

  select * into v_existing
  from public.events
  where venue_id = p_venue_id and source_key = v_key
  for update;

  if not found then
    insert into public.events (
      venue_id, source, source_key, title, description, starts_at, doors_at, ends_at,
      status, ticket_url, source_url, flyer_source_url, price_min, price_max, is_free
    ) values (
      p_venue_id, 'scraper', v_key, v_title, v_description, v_starts_at, v_doors_at, v_ends_at,
      case when v_cancelled then 'cancelled'::public.event_status else 'published' end,
      v_ticket_url, v_source_url, v_flyer_url, v_price_min, v_price_max, v_is_free
    )
    returning id into v_event_id;

    insert into public.event_artists (event_id, artist_id, billing_order)
    select v_event_id, a.id, (a.ord - 1)::smallint
    from unnest(v_artist_ids) with ordinality as a (id, ord);

    insert into public.event_genres (event_id, genre_id)
    select v_event_id, unnest(v_genre_ids);

    return 'inserted';
  end if;

  v_event_id := v_existing.id;
  v_status := case
    when v_existing.status = 'hidden' then 'hidden'::public.event_status
    when v_cancelled then 'cancelled'::public.event_status
    else 'published'::public.event_status
  end;

  select coalesce(array_agg(artist_id order by billing_order), '{}')
  into v_old_artists
  from public.event_artists where event_id = v_event_id;

  select coalesce(array_agg(genre_id order by genre_id), '{}')
  into v_old_genres
  from public.event_genres where event_id = v_event_id;

  if v_existing.title is not distinct from v_title
    and v_existing.description is not distinct from v_description
    and v_existing.starts_at is not distinct from v_starts_at
    and v_existing.doors_at is not distinct from v_doors_at
    and v_existing.ends_at is not distinct from v_ends_at
    and v_existing.status is not distinct from v_status
    and v_existing.ticket_url is not distinct from v_ticket_url
    and v_existing.source_url is not distinct from v_source_url
    and v_existing.flyer_source_url is not distinct from v_flyer_url
    and v_existing.price_min is not distinct from v_price_min
    and v_existing.price_max is not distinct from v_price_max
    and v_existing.is_free is not distinct from v_is_free
    and v_old_artists = v_artist_ids
    and v_old_genres = v_genre_ids
  then
    return 'unchanged';
  end if;

  update public.events set
    title = v_title,
    description = v_description,
    starts_at = v_starts_at,
    doors_at = v_doors_at,
    ends_at = v_ends_at,
    status = v_status,
    ticket_url = v_ticket_url,
    source_url = v_source_url,
    flyer_source_url = v_flyer_url,
    price_min = v_price_min,
    price_max = v_price_max,
    is_free = v_is_free
  where id = v_event_id;

  if v_old_artists <> v_artist_ids then
    delete from public.event_artists where event_id = v_event_id;
    insert into public.event_artists (event_id, artist_id, billing_order)
    select v_event_id, a.id, (a.ord - 1)::smallint
    from unnest(v_artist_ids) with ordinality as a (id, ord);
  end if;

  if v_old_genres <> v_genre_ids then
    delete from public.event_genres where event_id = v_event_id;
    insert into public.event_genres (event_id, genre_id)
    select v_event_id, unnest(v_genre_ids);
  end if;

  return 'updated';
end;
$$;

comment on function public.ingest_upsert_show(uuid, jsonb) is
  'Idempotent write of one scraped show with lineup and genres. Service role only.';

revoke execute on function public.ingest_upsert_show(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_upsert_show(uuid, jsonb) to service_role;

-- After a successful scrape of a venue, cancels its upcoming published scraped shows whose
-- source_key wasn't seen this time (the venue took the listing down). Returns how many.
-- If the show comes back later, ingest_upsert_show publishes it again; hidden shows are left alone.
--
-- Guard: when more than half of the upcoming shows (and more than 2) are missing, that's far
-- more likely a broken parser than a wave of cancellations, so it raises instead (the run is
-- logged as failed and the scheduled job alerts).
create function public.ingest_cancel_missing(p_venue_id uuid, p_seen_keys text[], p_now timestamptz default now())
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_upcoming integer;
  v_missing  integer;
begin
  select count(*), count(*) filter (where not (e.source_key = any (coalesce(p_seen_keys, '{}'))))
  into v_upcoming, v_missing
  from public.events e
  where e.venue_id = p_venue_id and e.source = 'scraper' and e.status = 'published' and e.starts_at > p_now;

  if v_missing = 0 then
    return 0;
  end if;
  if v_missing > 2 and v_missing * 2 > v_upcoming then
    raise exception 'ingest_cancel_missing: % of % upcoming shows are missing from this scrape; not cancelling them (check the scraper)',
      v_missing, v_upcoming;
  end if;

  update public.events e set status = 'cancelled'
  where e.venue_id = p_venue_id and e.source = 'scraper' and e.status = 'published' and e.starts_at > p_now
    and not (e.source_key = any (coalesce(p_seen_keys, '{}')));
  return v_missing;
end;
$$;

comment on function public.ingest_cancel_missing(uuid, text[], timestamptz) is
  'Cancels upcoming scraped shows missing from the latest scrape, with a broken-parser guard. Service role only.';

revoke execute on function public.ingest_cancel_missing(uuid, text[], timestamptz) from public, anon, authenticated;
grant execute on function public.ingest_cancel_missing(uuid, text[], timestamptz) to service_role;

-- Cache of artist lookups against a music catalogue (iTunes Search, ~20 requests/minute),
-- so a scheduled run only looks up names it hasn't seen recently. Keyed by a normalised name.
-- genre is the catalogue's primary genre ("Alternative", "Comedy"...), null when nothing matched.
create table public.artist_lookups (
  name_key   text primary key check (length(name_key) > 0),
  source     text not null default 'itunes',
  genre      text,
  checked_at timestamptz not null default now()
);

alter table public.artist_lookups enable row level security;

-- Written only by the scrapers (service role, which bypasses RLS); admins may read it.
revoke all on public.artist_lookups from anon, authenticated;
grant select on public.artist_lookups to authenticated;

create policy "Admins can read artist lookups" on public.artist_lookups
  for select to authenticated
  using ((select public.is_admin()));
