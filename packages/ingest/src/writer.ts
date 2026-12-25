import { GENRES } from "@corkboard/shared";
import type { Db } from "./db.js";
import { toPayload } from "./normalize.js";
import type { RawShow, VenueInfo } from "./types.js";

export interface WriteCounts {
    inserted: number;
    updated: number;
    unchanged: number;
    failed: number;
    /** Shows stored as cancelled: cancelled at the source, or gone from the listings. */
    cancelled: number;
}

export const emptyCounts = (): WriteCounts => ({ inserted: 0, updated: 0, unchanged: 0, failed: 0, cancelled: 0 });

/** Creates the genre vocabulary rows that don't exist yet (hosted projects have no seed). */
export async function ensureGenres(db: Db): Promise<void> {
    const { error } = await db
        .from("genres")
        .upsert(GENRES.map((g) => ({ slug: g.slug, name: g.name })), { onConflict: "slug", ignoreDuplicates: true });
    if (error) throw new Error(`ensureGenres: ${error.message}`);
}

/** Creates the venue row if it's missing; never overwrites edits made in the app. */
export async function ensureVenue(db: Db, venue: VenueInfo): Promise<void> {
    const { error } = await db.from("venues").upsert(
        {
            id: venue.id,
            name: venue.name,
            address: venue.address,
            latitude: venue.latitude,
            longitude: venue.longitude,
            website_url: venue.websiteUrl,
        },
        { onConflict: "id", ignoreDuplicates: true },
    );
    if (error) throw new Error(`ensureVenue(${venue.name}): ${error.message}`);
}

export async function writeShows(
    db: Db,
    venue: VenueInfo,
    shows: RawShow[],
    log: (msg: string) => void,
): Promise<WriteCounts> {
    const counts = emptyCounts();
    for (const show of shows) {
        const { data, error } = await db.rpc("ingest_upsert_show", { p_venue_id: venue.id, p_show: { ...toPayload(show) } });
        if (error) {
            counts.failed++;
            log(`  ! ${show.title}: ${error.message}`);
            continue;
        }
        if (data === "inserted" || data === "updated" || data === "unchanged") counts[data]++;
        if (show.cancelled && data !== "unchanged") counts.cancelled++;
    }
    return counts;
}

/**
 * Cancels the venue's upcoming scraped shows that weren't in this scrape (taken down by the
 * venue). Throws if most of them are missing: the database refuses, as that's likely a broken parser.
 */
export async function cancelMissing(db: Db, venue: VenueInfo, seenKeys: string[]): Promise<number> {
    const { data, error } = await db.rpc("ingest_cancel_missing", { p_venue_id: venue.id, p_seen_keys: seenKeys });
    if (error) throw new Error(error.message);
    return data ?? 0;
}

export async function startRun(db: Db, venue: VenueInfo, scraper: string): Promise<number | null> {
    const { data, error } = await db.from("scrape_runs").insert({ venue_id: venue.id, scraper }).select("id").single();
    if (error) throw new Error(`startRun: ${error.message}`);
    return data?.id ?? null;
}

export async function finishRun(
    db: Db,
    runId: number | null,
    result: { found: number; counts: WriteCounts; error: string | null },
): Promise<void> {
    if (runId === null) return;
    const { error } = await db
        .from("scrape_runs")
        .update({
            finished_at: new Date().toISOString(),
            found: result.found,
            inserted: result.counts.inserted,
            updated: result.counts.updated,
            cancelled: result.counts.cancelled,
            error: result.error,
        })
        .eq("id", runId);
    if (error) throw new Error(`finishRun: ${error.message}`);
}
