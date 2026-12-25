import { detectGenres, isGenreSlug } from "@corkboard/shared";
import type { RawShow } from "./types.js";

/** The JSON shape `ingest_upsert_show(p_venue_id, p_show)` expects. */
export interface ShowPayload {
    source_key: string;
    title: string;
    starts_at: string;
    doors_at: string | null;
    ends_at: string | null;
    description: string | null;
    ticket_url: string | null;
    source_url: string | null;
    flyer_source_url: string | null;
    price_min: number | null;
    price_max: number | null;
    is_free: boolean;
    cancelled: boolean;
    artists: string[];
    genres: string[];
}

/** Dedupes names case-insensitively, keeping the first spelling and order. */
function uniqueNames(names: string[]): string[] {
    const seen = new Set<string>();
    return names.filter((n) => {
        const k = n.trim().toLowerCase();
        if (!k || seen.has(k)) return false;
        seen.add(k);
        return true;
    });
}

export function toPayload(show: RawShow): ShowPayload {
    const artists = uniqueNames(show.artists.length > 0 ? show.artists : [show.title]);
    // Titles and names are short and deliberate; descriptions are prose, so only unambiguous keywords count there.
    const detected = [...detectGenres([show.title, ...artists].join("\n")), ...detectGenres(show.description ?? "", { strict: true })];
    const genres = [...new Set([...show.genres.filter(isGenreSlug), ...detected])];

    return {
        source_key: show.sourceKey,
        title: show.title,
        starts_at: show.startsAt.toISOString(),
        doors_at: show.doorsAt?.toISOString() ?? null,
        ends_at: show.endsAt?.toISOString() ?? null,
        description: show.description,
        ticket_url: show.ticketUrl,
        source_url: show.sourceUrl,
        flyer_source_url: show.imageUrl,
        price_min: show.priceMin,
        price_max: show.priceMax,
        is_free: show.isFree,
        cancelled: show.cancelled,
        artists,
        genres,
    };
}
