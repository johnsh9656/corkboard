/**
 * Domain types shared by the app and the ingest package.
 *
 * These describe what the product works with, not database rows: `lib/data`
 * in the app (and the ingest writer) map rows to these shapes. Field names
 * follow the v2 database schema (camelCase here, snake_case in Postgres).
 *
 * Conventions:
 * - Ids are UUID strings.
 * - Times are ISO 8601 strings in UTC (from `timestamptz`). Convert to
 *   America/Toronto only for display.
 * - Missing values are `null`, not `undefined`, so every field is always present.
 * - Prices are in Canadian dollars.
 */

/** Ids are UUIDs. */
export type Id = string;

/** ISO 8601 timestamp in UTC, e.g. "2026-03-14T00:30:00Z". */
export type IsoDateTime = string;

export interface GeoPoint {
    latitude: number;
    longitude: number;
}

export interface Venue {
    id: Id;
    name: string;
    address: string | null;
    location: GeoPoint | null;
    description: string | null;
    websiteUrl: string | null;
    imageUrl: string | null;
}

export interface Artist {
    id: Id;
    name: string;
    genres: string[];
    imageUrl: string | null;
}

/** One act on a show's bill. */
export interface LineupSlot {
    artist: Artist;
    /** 0 is the headliner; higher numbers play earlier or are support. */
    billingOrder: number;
    setTime: IsoDateTime | null;
}

export type ShowStatus = "published" | "hidden" | "cancelled";
export type ShowSource = "scraper" | "submission" | "admin";

export interface Show {
    id: Id;
    title: string;
    description: string | null;
    venue: Venue;
    /** Sorted by billingOrder. */
    lineup: LineupSlot[];
    genres: string[];
    startsAt: IsoDateTime;
    doorsAt: IsoDateTime | null;
    endsAt: IsoDateTime | null;
    status: ShowStatus;
    source: ShowSource;
    ticketUrl: string | null;
    priceMin: number | null;
    priceMax: number | null;
    isFree: boolean;
    flyerUrl: string | null;
}
