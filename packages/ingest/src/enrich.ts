import type { Db } from "./db.js";
import { artistNameKey, genresFromCatalogue, isComedyGenre, itunesSearchUrl, pickItunesGenre, type ItunesArtist } from "./lib/itunes.js";
import type { ParseResult, RawShow } from "./types.js";

/**
 * Adds catalogue genres to scraped shows and drops comedians that mixed-use venues list
 * alongside concerts. One iTunes lookup per headliner, cached in `artist_lookups`.
 */

export interface CachedLookup {
    genre: string | null;
    checkedAt: Date;
}

export interface LookupStore {
    get(keys: string[]): Promise<Map<string, CachedLookup>>;
    put(rows: { nameKey: string; genre: string | null }[]): Promise<void>;
}

/** Matches are re-checked after 60 days, misses after 14 (new artists get added to iTunes). */
const HIT_TTL_MS = 60 * 86_400_000;
const MISS_TTL_MS = 14 * 86_400_000;

function isFresh(c: CachedLookup, now: Date): boolean {
    return now.getTime() - c.checkedAt.getTime() < (c.genre === null ? MISS_TTL_MS : HIT_TTL_MS);
}

export function memoryLookupStore(seed: Record<string, string | null> = {}): LookupStore {
    const rows = new Map<string, CachedLookup>(Object.entries(seed).map(([k, genre]) => [k, { genre, checkedAt: new Date() }]));
    return {
        get: async (keys) => new Map(keys.flatMap((k) => (rows.has(k) ? [[k, rows.get(k)!] as const] : []))),
        put: async (puts) => {
            for (const p of puts) rows.set(p.nameKey, { genre: p.genre, checkedAt: new Date() });
        },
    };
}

/** The artist_lookups table. With readOnly (dry runs) new lookups are kept in memory only. */
export function dbLookupStore(db: Db, opts: { readOnly?: boolean } = {}): LookupStore {
    const memory = memoryLookupStore();
    return {
        async get(keys) {
            const found = await memory.get(keys);
            const missing = keys.filter((k) => !found.has(k));
            for (let i = 0; i < missing.length; i += 100) {
                const { data, error } = await db.from("artist_lookups").select("name_key, genre, checked_at").in("name_key", missing.slice(i, i + 100));
                if (error) throw new Error(`artist_lookups: ${error.message}`);
                for (const r of data) found.set(r.name_key, { genre: r.genre, checkedAt: new Date(r.checked_at) });
            }
            return found;
        },
        async put(rows) {
            await memory.put(rows);
            if (opts.readOnly || rows.length === 0) return;
            const now = new Date().toISOString();
            const { error } = await db
                .from("artist_lookups")
                .upsert(rows.map((r) => ({ name_key: r.nameKey, genre: r.genre, source: "itunes", checked_at: now })), { onConflict: "name_key" });
            if (error) throw new Error(`artist_lookups: ${error.message}`);
        },
    };
}

/** iTunes allows about 20 requests a minute: space calls 3.1 s apart. */
export function itunesLookup(fetchJson: (url: string) => Promise<unknown>, spacingMs = 3100): (name: string) => Promise<string | null> {
    let last = 0;
    return async (name) => {
        const wait = last + spacingMs - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        last = Date.now();
        const json = (await fetchJson(itunesSearchUrl(name))) as { results?: ItunesArtist[] };
        return pickItunesGenre(json.results ?? [], name);
    };
}

export interface EnrichDeps {
    store: LookupStore;
    /** Looks a name up in the catalogue; omit to use cached results only (no requests). */
    lookup?: (name: string) => Promise<string | null>;
    log?: (msg: string) => void;
    now?: Date;
}

const headliner = (s: RawShow) => s.artists[0] ?? s.title;

/**
 * Tribute acts often share a name with an unrelated artist (iTunes' "Dreamer" is a metal band,
 * not the Supertramp tribute), so they aren't looked up. Checked on the title and opening lines.
 */
const TRIBUTE = /\btribute\b|\bexperience\b|\b(?:music|songs|hits) of\b|\brevisited\b|\bcollection\b/i;
export function looksLikeTribute(s: RawShow): boolean {
    const opening = (s.description ?? "").split("\n").slice(0, 2).join("\n");
    return TRIBUTE.test(`${s.title}\n${opening}`);
}
const lookupName = (s: RawShow) => (looksLikeTribute(s) ? "" : artistNameKey(headliner(s)));

export async function enrichShows(result: ParseResult, deps: EnrichDeps): Promise<ParseResult> {
    const now = deps.now ?? new Date();
    const keys = [...new Set(result.shows.map(lookupName).filter(Boolean))];
    const cache = await deps.store.get(keys);

    const fresh: { nameKey: string; genre: string | null }[] = [];
    let failures = 0;
    for (const show of result.shows) {
        const name = headliner(show);
        const key = lookupName(show);
        if (!key) continue;
        const cached = cache.get(key);
        // Without a lookup function (--no-lookup), cached results are used however old they are.
        if (cached && (isFresh(cached, now) || !deps.lookup)) continue;
        if (!deps.lookup) continue;
        try {
            const genre = await deps.lookup(name);
            cache.set(key, { genre, checkedAt: now });
            fresh.push({ nameKey: key, genre });
        } catch (err) {
            // A lookup outage shouldn't stop the scrape: the show just gets no catalogue genre.
            failures++;
            if (failures === 1) deps.log?.(`  lookup failed for "${name}": ${err instanceof Error ? err.message : String(err)}`);
        }
    }
    await deps.store.put(fresh);
    if (fresh.length > 0) deps.log?.(`  looked up ${fresh.length} artist(s) on iTunes`);

    const shows: RawShow[] = [];
    const skipped = [...result.skipped];
    for (const show of result.shows) {
        const key = lookupName(show);
        const genre = key ? (cache.get(key)?.genre ?? null) : null;
        if (isComedyGenre(genre)) {
            skipped.push({ title: show.title, reason: `comedian (iTunes: ${genre})`, sourceKey: show.sourceKey });
            continue;
        }
        shows.push({ ...show, genres: [...new Set([...show.genres, ...genresFromCatalogue(genre)])] });
    }
    return { ...result, shows, skipped };
}
