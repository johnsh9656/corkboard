<h1 align="center">📍 Corkboard</h1>

## 🎧 Project Overview

**Corkboard** is a mobile-first app for discovering local music shows in Hamilton.

Breaking into the city’s live music scene can be tough, especially for students or newcomers. Corkboard makes it easy to discover indie gigs, pub shows, house events, and pop-up performances through a clean, map-based and timeline-based feed. The app curates content from community sources like Instagram, Facebook, and venue calendars, as well as users.

---

### 🔑 Key Features (Planned for MVP)
- 📍 Map and timeline views of upcoming shows
- 🎫 Event detail pages with flyer, cost, genre, venue
- 🧾 Show submission form with moderation queue
- 🔎 Filtering by genre, venue type, and date
- 🧠 Personalized show recommendations (embeddings-based ranking)
- 🧑‍💻 Admin dashboard for curators

---

### 🛠️ Technologies
- **Frontend:** React Native, TailwindCSS
- **Backend:** Firebase (Auth, Firestore, Cloud Functions)
- **Hosting:** Firebase Hosting
- **Map SDK:** Google Maps SDK
- **Storage:** Firebase Storage or Cloudinary
- **Search / ML:** OpenAI embeddings, Pinecone or ChromaDB
- **External APIs:** Spotify Web API, IG scraping (optional), Eventbrite (optional)

---
## Contributors :handshake:

| Contributor                                                                                                     | Expertise & Tools                                                                                                                                                                                                                                   | Notable Contributions                                                                                                                                                        |
| --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [**Harrison Johns**](https://github.com/johnsh9656) <br/><i>Project Lead</i> |  |  |
| [**Ian Yeh**](https://github.com/ian-yeh) <br/><i>Frontend Team</i> | | |
| [**Billy Wu**](https://github.com/Billy423) <br/><i>Backend Developer</i> |  |  |  |
| [**Alex Horton**](https://github.com/needlesndpins)<br/><i>Backend Developer</i> |  |  |  |
| [**Mila Serafimovska**](https://github.com/mila-sera) <br/><i> Frontend Team</i> |  |  |  |
| [**Yanna Lazarova**](https://github.com/yanna-nl) <br/><i>Frontend Team</i> | | |
| [**Austin Bray**](https://github.com/austinbray77) <br/><i>Backend Developer</i> |  |  |  |
| [**Shiv Patel**](https://github.com/Shiv-sp) <br/><i>Frontend Developer</i> |  |  |  |
| [**Ahmed Zafar**](https://github.com/ahmed-z5645) <br/><i>Backend Developer</i> |  |  |  |
| [**Angela Fernando**](https://github.com/angefern)<br/><i>Backend Developer</i> |  |  |  |
|  |  |  |  |

## Running locally

Corkboard is being rebuilt. Until the new app exists, `pnpm dev` runs the original (v1) backend and app, which now live in [`legacy/`](./legacy).

**You need:** Node 22+, [pnpm](https://pnpm.io/installation) (`npm install -g pnpm`), and Android Studio with an Android emulator. Works on Windows, macOS and Linux.

1. Put the backend's Supabase settings in `legacy/backend/.env` (see `legacy/backend/env.example`).
2. Install dependencies:
   ```sh
   pnpm install          # workspace packages
   pnpm setup:legacy     # npm ci in legacy/backend and legacy/frontend
   ```
3. Start an Android emulator, then run:
   ```sh
   pnpm dev
   ```
   This starts the backend on port 3000 and, once it's listening, builds the Expo app and opens it on the emulator. Output from each is labelled `[backend]` and `[app]`. The app reaches the backend at `http://10.0.2.2:3000` (the emulator's address for your computer).

To run them separately: `pnpm dev:backend` and `pnpm dev:app`.

**Troubleshooting:** if `adb devices` lists an `offline` emulator you didn't start (for example `emulator-5562`) and the app step fails with `could not connect to TCP port`, another program is listening on an emulator port (Native Instruments' NTKDaemon uses 5563). Set the user environment variable `ADB_LOCAL_TRANSPORT_MAX_PORT=5561`, then run `adb kill-server`.

### Database (v2)

The new backend is Supabase. For local development you need [Docker Desktop](https://www.docker.com/products/docker-desktop/) running; the Supabase CLI is installed by `pnpm install`.

```sh
pnpm db:start     # local Supabase (Studio at http://127.0.0.1:54323)
pnpm db:reset     # rebuild the local database from supabase/migrations and seed.sql
pnpm db:test      # database tests (pgTAP): RLS policies and schema rules
pnpm db:types     # regenerate packages/shared/src/db.ts from the local schema
pnpm db:stop
```

### Scrapers (v2)

Venue scrapers live in `packages/ingest`. By default they write to the local database (`pnpm db:start` first).

```sh
pnpm ingest --list                      # list the venues
pnpm ingest --all --dry-run             # scrape and print, write nothing
pnpm ingest --venue mills,bridgeworks   # scrape and write to the local database
pnpm ingest --all --dry-run --no-lookup # quick check: no new iTunes lookups (uses the cache)
pnpm ingest:fixtures                    # re-save the venue pages used by the parser tests
pnpm ingest:preview                     # write packages/ingest/preview.html: stored shows with their flyers
```

`--remote` writes to the hosted project instead, using `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from `packages/ingest/.env` (see `.env.example`). `pnpm ingest:preview --remote` previews the hosted data (read-only); `--all` includes cancelled and hidden shows.

How a run works:

- Each venue's public listings are read: Squarespace pages (Mills Hardware, Bridgeworks), The Events Calendar's REST API (Corktown Pub, McIntyre), and, for TD Coliseum, FirstOntario Concert Hall and The Studio, the Ticketmaster Discovery API plus TD Coliseum's website (for the Hamilton Philharmonic, which sells tickets itself). The Ticketmaster key (`TICKETMASTER_DISCOVERY_KEY`, free) is optional: without it, all three rooms come from the website.
- Each headliner is looked up on the iTunes Search API for a genre. Comedians that mixed-use venues list next to concerts are skipped. Lookups are cached in `artist_lookups`, so the first run takes a few minutes and later ones are quick.
- Writes are idempotent: running twice changes nothing. A show an admin hid stays hidden. An upcoming show that disappears from the venue's site is marked cancelled (it's published again if it comes back). If most of a venue's shows vanish at once, the run fails instead, because that usually means the site changed and the parser needs updating.
- Every run is logged in `scrape_runs`.

## Repo layout

```
packages/shared   domain types shared by the app and scrapers
packages/ingest   venue scrapers (Node + cheerio) and the database writer
supabase/         database config, migrations and seed data (Supabase CLI)
legacy/           v1 code, kept as reference (backend, frontend, admin-dashboard)
```

## For More Information.....
### [v1 project roadmap](./legacy/PROJECT-ROADMAP.md)









