-- Corkboard v2 baseline schema.
--
-- Conventions
--   * Every time is timestamptz (stored UTC, displayed in America/Toronto by the app).
--   * Every table has RLS enabled. Writes that aren't a user's own rows are admin-only;
--     scrapers and edge functions use the service role, which bypasses RLS.
--   * Admins are users whose JWT has app_metadata.role = 'admin' (set in the dashboard
--     or with the service role; users can't change their own app_metadata).
--   * No seed data here: see supabase/seed.sql.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------

create type public.event_status as enum ('published', 'hidden', 'cancelled');
create type public.event_source as enum ('scraper', 'submission', 'admin');
create type public.submission_status as enum ('pending', 'approved', 'rejected');
create type public.push_platform as enum ('android', 'ios');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- True when the caller's JWT carries app_metadata.role = 'admin'.
create function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

comment on function public.is_admin() is
  'True when the current JWT has app_metadata.role = admin. Used by RLS policies.';

-- Keeps updated_at current on UPDATE.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Catalogue: venues, artists, genres
-- ---------------------------------------------------------------------------

create table public.venues (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  address     text,
  latitude    double precision check (latitude between -90 and 90),
  longitude   double precision check (longitude between -180 and 180),
  description text,
  website_url text,
  image_path  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint venues_coordinates_paired check ((latitude is null) = (longitude is null))
);

create table public.artists (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  bio        text,
  image_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One artist per name, ignoring case and surrounding spaces (ingest get-or-create relies on it).
create unique index artists_name_key on public.artists (lower(trim(name)));

create table public.genres (
  id   uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

create table public.artist_genres (
  artist_id uuid not null references public.artists (id) on delete cascade,
  genre_id  uuid not null references public.genres (id) on delete cascade,
  primary key (artist_id, genre_id)
);

create index artist_genres_genre_id_idx on public.artist_genres (genre_id);

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user, created by trigger on sign-up)
-- ---------------------------------------------------------------------------

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_path  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.profile_genres (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  genre_id   uuid not null references public.genres (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, genre_id)
);

create index profile_genres_genre_id_idx on public.profile_genres (genre_id);

-- ---------------------------------------------------------------------------
-- Events (shows) and lineups
-- ---------------------------------------------------------------------------

create table public.events (
  id           uuid primary key default gen_random_uuid(),
  venue_id     uuid not null references public.venues (id) on delete restrict,
  title        text not null check (length(trim(title)) > 0),
  description  text,
  starts_at    timestamptz not null,
  doors_at     timestamptz,
  ends_at      timestamptz,
  status       public.event_status not null default 'published',
  source       public.event_source not null,
  -- Stable identity within a venue for idempotent ingest upserts (source URL, or
  -- venue + date + normalised headliner when a venue lists every show on one page).
  source_key   text,
  source_url   text,
  ticket_url   text,
  price_min    numeric(8, 2) check (price_min >= 0),
  price_max    numeric(8, 2) check (price_max >= 0),
  is_free      boolean not null default false,
  flyer_path   text,
  submitted_by uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint events_price_range check (price_max is null or price_min is null or price_max >= price_min),
  constraint events_free_has_no_price check (not is_free or coalesce(price_min, 0) = 0),
  constraint events_doors_before_start check (doors_at is null or doors_at <= starts_at),
  constraint events_ends_after_start check (ends_at is null or ends_at > starts_at),
  constraint events_source_key_unique unique (venue_id, source_key)
);

create index events_starts_at_idx on public.events (starts_at);
create index events_venue_starts_at_idx on public.events (venue_id, starts_at);
create index events_submitted_by_idx on public.events (submitted_by);

create table public.event_artists (
  event_id      uuid not null references public.events (id) on delete cascade,
  artist_id     uuid not null references public.artists (id) on delete restrict,
  -- 0 = headliner; higher numbers are support acts.
  billing_order smallint not null default 0 check (billing_order >= 0),
  set_time      timestamptz,
  primary key (event_id, artist_id)
);

create index event_artists_artist_id_idx on public.event_artists (artist_id);

create table public.event_genres (
  event_id uuid not null references public.events (id) on delete cascade,
  genre_id uuid not null references public.genres (id) on delete cascade,
  primary key (event_id, genre_id)
);

create index event_genres_genre_id_idx on public.event_genres (genre_id);

-- ---------------------------------------------------------------------------
-- User activity: saves and follows
-- ---------------------------------------------------------------------------

create table public.saves (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  event_id   uuid not null references public.events (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

create index saves_event_id_idx on public.saves (event_id);

create table public.venue_follows (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  venue_id   uuid not null references public.venues (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, venue_id)
);

create index venue_follows_venue_id_idx on public.venue_follows (venue_id);

create table public.artist_follows (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  artist_id  uuid not null references public.artists (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, artist_id)
);

create index artist_follows_artist_id_idx on public.artist_follows (artist_id);

-- ---------------------------------------------------------------------------
-- Submissions (user-submitted shows awaiting moderation)
-- ---------------------------------------------------------------------------

create table public.submissions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  status        public.submission_status not null default 'pending',
  title         text not null check (length(trim(title)) > 0),
  description   text,
  starts_at     timestamptz not null,
  doors_at      timestamptz,
  -- Either an existing venue, or a new one described by name/address.
  venue_id      uuid references public.venues (id) on delete set null,
  venue_name    text,
  venue_address text,
  -- Artist names in billing order (headliner first); matched or created on approval.
  lineup        text[] not null default '{}',
  ticket_url    text,
  price_min     numeric(8, 2) check (price_min >= 0),
  price_max     numeric(8, 2) check (price_max >= 0),
  is_free       boolean not null default false,
  flyer_path    text,
  -- Moderation
  reviewed_by   uuid references public.profiles (id) on delete set null,
  reviewed_at   timestamptz,
  review_note   text,
  event_id      uuid references public.events (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint submissions_has_venue check (venue_id is not null or length(trim(coalesce(venue_name, ''))) > 0),
  constraint submissions_price_range check (price_max is null or price_min is null or price_max >= price_min),
  constraint submissions_doors_before_start check (doors_at is null or doors_at <= starts_at)
);

create index submissions_user_id_idx on public.submissions (user_id);
create index submissions_pending_idx on public.submissions (created_at) where status = 'pending';
create index submissions_venue_id_idx on public.submissions (venue_id);
create index submissions_event_id_idx on public.submissions (event_id);
create index submissions_reviewed_by_idx on public.submissions (reviewed_by);

-- ---------------------------------------------------------------------------
-- Push tokens and ingest logging
-- ---------------------------------------------------------------------------

create table public.push_tokens (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  token        text not null unique,
  platform     public.push_platform not null,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index push_tokens_user_id_idx on public.push_tokens (user_id);

create table public.scrape_runs (
  id          bigint generated always as identity primary key,
  venue_id    uuid references public.venues (id) on delete set null,
  scraper     text not null,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  found       integer not null default 0 check (found >= 0),
  inserted    integer not null default 0 check (inserted >= 0),
  updated     integer not null default 0 check (updated >= 0),
  cancelled   integer not null default 0 check (cancelled >= 0),
  error       text
);

create index scrape_runs_venue_started_idx on public.scrape_runs (venue_id, started_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

create trigger venues_set_updated_at before update on public.venues
  for each row execute function public.set_updated_at();
create trigger artists_set_updated_at before update on public.artists
  for each row execute function public.set_updated_at();
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger events_set_updated_at before update on public.events
  for each row execute function public.set_updated_at();
create trigger submissions_set_updated_at before update on public.submissions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
-- Explicit, so the migration doesn't depend on a project's default privileges
-- (Supabase's defaults grant ALL, including TRUNCATE, which RLS doesn't cover).
-- The API roles get plain read/write; RLS below decides which rows. service_role
-- keeps its defaults. Future migrations should grant their new tables the same way.

revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Trigger functions are never called directly.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
-- (select fn()) instead of fn() lets Postgres evaluate it once per query, not per row.

alter table public.venues         enable row level security;
alter table public.artists        enable row level security;
alter table public.genres         enable row level security;
alter table public.artist_genres  enable row level security;
alter table public.profiles       enable row level security;
alter table public.profile_genres enable row level security;
alter table public.events         enable row level security;
alter table public.event_artists  enable row level security;
alter table public.event_genres   enable row level security;
alter table public.saves          enable row level security;
alter table public.venue_follows  enable row level security;
alter table public.artist_follows enable row level security;
alter table public.submissions    enable row level security;
alter table public.push_tokens    enable row level security;
alter table public.scrape_runs    enable row level security;

-- Catalogue: public read, admin write.
create policy "Anyone can read venues" on public.venues
  for select to anon, authenticated using (true);
create policy "Admins can insert venues" on public.venues
  for insert to authenticated with check ((select public.is_admin()));
create policy "Admins can update venues" on public.venues
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins can delete venues" on public.venues
  for delete to authenticated using ((select public.is_admin()));

create policy "Anyone can read artists" on public.artists
  for select to anon, authenticated using (true);
create policy "Admins can insert artists" on public.artists
  for insert to authenticated with check ((select public.is_admin()));
create policy "Admins can update artists" on public.artists
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins can delete artists" on public.artists
  for delete to authenticated using ((select public.is_admin()));

create policy "Anyone can read genres" on public.genres
  for select to anon, authenticated using (true);
create policy "Admins can insert genres" on public.genres
  for insert to authenticated with check ((select public.is_admin()));
create policy "Admins can update genres" on public.genres
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins can delete genres" on public.genres
  for delete to authenticated using ((select public.is_admin()));

create policy "Anyone can read artist genres" on public.artist_genres
  for select to anon, authenticated using (true);
create policy "Admins can insert artist genres" on public.artist_genres
  for insert to authenticated with check ((select public.is_admin()));
create policy "Admins can delete artist genres" on public.artist_genres
  for delete to authenticated using ((select public.is_admin()));

-- Events: everyone sees published and cancelled shows; hidden ones only admins.
create policy "Anyone can read visible events" on public.events
  for select to anon, authenticated
  using (status <> 'hidden' or (select public.is_admin()));
create policy "Admins can insert events" on public.events
  for insert to authenticated with check ((select public.is_admin()));
create policy "Admins can update events" on public.events
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins can delete events" on public.events
  for delete to authenticated using ((select public.is_admin()));

-- Lineups and event genres follow their event's visibility (the subquery is itself
-- filtered by the events policy).
create policy "Anyone can read lineups of visible events" on public.event_artists
  for select to anon, authenticated
  using (exists (select 1 from public.events e where e.id = event_id));
create policy "Admins can insert lineups" on public.event_artists
  for insert to authenticated with check ((select public.is_admin()));
create policy "Admins can update lineups" on public.event_artists
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins can delete lineups" on public.event_artists
  for delete to authenticated using ((select public.is_admin()));

create policy "Anyone can read genres of visible events" on public.event_genres
  for select to anon, authenticated
  using (exists (select 1 from public.events e where e.id = event_id));
create policy "Admins can insert event genres" on public.event_genres
  for insert to authenticated with check ((select public.is_admin()));
create policy "Admins can delete event genres" on public.event_genres
  for delete to authenticated using ((select public.is_admin()));

-- Profiles: users read and update their own; admins read all. Rows are created by
-- the sign-up trigger and deleted with the auth user.
create policy "Users can read their own profile" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy "Users can update their own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- A user's own rows: favourite genres, saves, follows, push tokens.
create policy "Users manage their own favourite genres" on public.profile_genres
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Users manage their own saves" on public.saves
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Users manage their own venue follows" on public.venue_follows
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Users manage their own artist follows" on public.artist_follows
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Users manage their own push tokens" on public.push_tokens
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Submissions: users create pending submissions and see or withdraw their own;
-- admins see and moderate all.
create policy "Users can read their own submissions" on public.submissions
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "Users can create pending submissions" on public.submissions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
    and review_note is null
    and event_id is null
  );
create policy "Users can withdraw their pending submissions" on public.submissions
  for delete to authenticated
  using ((user_id = (select auth.uid()) and status = 'pending') or (select public.is_admin()));
create policy "Admins can moderate submissions" on public.submissions
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Ingest logs: admins read; only the service role writes.
create policy "Admins can read scrape runs" on public.scrape_runs
  for select to authenticated using ((select public.is_admin()));
