import { detectGenres, type GenreSlug } from "@corkboard/shared";

/**
 * Artist lookups against the iTunes Search API (free, no key, ~20 requests a minute).
 * Only an exact (normalised) name match counts, and only its primary genre is used: iTunes
 * lists the most relevant artist first, so "David Cross" -> Comedy, "Nickelback" -> Rock.
 */

export interface ItunesArtist {
    artistName?: string;
    primaryGenreName?: string;
}

/** Normalised name for matching and caching: case, accents, "&"/"and" and a leading "The" ignored. */
export function artistNameKey(name: string): string {
    return name
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/&/g, " and ")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
        .replace(/^the\s+/, "");
}

export function itunesSearchUrl(name: string): string {
    return `https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=musicArtist&country=CA&limit=10`;
}

/** The primary genre of the first exact-name match, or null when no result has this name. */
export function pickItunesGenre(results: ItunesArtist[], name: string): string | null {
    const key = artistNameKey(name);
    const hit = results.find((r) => r.artistName && artistNameKey(r.artistName) === key && r.primaryGenreName);
    return hit?.primaryGenreName ?? null;
}

/** Comedy and Standup Comedy: a comedian, not a music show. */
export function isComedyGenre(genre: string | null): boolean {
    return genre !== null && /\bcomedy\b/i.test(genre);
}

/** iTunes genre names whose words don't match our keywords. Others go through detectGenres. */
const ITUNES_GENRES: Record<string, GenreSlug[]> = {
    dance: ["dance"],
    electronica: ["electronic"],
    "hip-hop/rap": ["hip-hop"],
    "r&b/soul": ["r-and-b", "soul"],
    soul: ["soul"],
    latino: ["latin"],
    "urbano latino": ["latin", "hip-hop"],
    worldwide: ["world"],
    "afro-beat": ["world"],
    "afro-pop": ["world"],
    "traditional folk": ["folk"],
    "contemporary folk": ["folk"],
    "heavy metal": ["metal", "hard-rock"],
    orchestral: ["classical"],
    opera: ["classical"],
    "big band": ["jazz"],
};

/**
 * Our genre slugs for a catalogue genre name, from iTunes ("Alternative Folk" -> alternative, folk)
 * or Ticketmaster ("Hip-Hop/Rap", "Dance/Electronic"). Unknown names ("Undefined") give none.
 */
export function genresFromCatalogue(genre: string | null): GenreSlug[] {
    if (!genre || isComedyGenre(genre)) return [];
    return ITUNES_GENRES[genre.toLowerCase()] ?? detectGenres(genre);
}
