/** A show as a parser found it, before it's written to the database. Times are UTC. */
export interface RawShow {
    /** Stable identity within the venue (an id from the source, or local date + headliner). */
    sourceKey: string;
    title: string;
    startsAt: Date;
    doorsAt: Date | null;
    endsAt: Date | null;
    description: string | null;
    /** Performer names in billing order, headliner first. */
    artists: string[];
    ticketUrl: string | null;
    sourceUrl: string | null;
    imageUrl: string | null;
    priceMin: number | null;
    priceMax: number | null;
    isFree: boolean;
    cancelled: boolean;
    /** Genre slugs the source itself states (e.g. categories); keyword detection adds more. */
    genres: string[];
    /** True when the source gave a date but no time, so startsAt uses a default time. */
    timeTbd: boolean;
}

/** Why a listing was skipped (reported per run, so filters stay visible). */
export interface Skipped {
    title: string;
    reason: string;
    /** Set when the venue still lists it (filtered after parsing), so it isn't treated as removed. */
    sourceKey?: string;
}

export interface ParseResult {
    shows: RawShow[];
    skipped: Skipped[];
    /** Some listings couldn't be read this time: don't treat missing shows as removed. */
    partial?: boolean;
    /** Shown in the run output, e.g. which source was used. */
    note?: string;
}

export interface VenueInfo {
    /** Venue row id (kept from v1 so existing links and seed data line up). */
    id: string;
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    websiteUrl: string | null;
}

export interface FetchDeps {
    fetchText: (url: string) => Promise<string>;
    fetchJson: (url: string) => Promise<unknown>;
    env: Record<string, string | undefined>;
}

export interface Scraper {
    /** Short CLI name, e.g. "mills". */
    key: string;
    venue: VenueInfo;
    scrape: (deps: FetchDeps) => Promise<ParseResult>;
}
