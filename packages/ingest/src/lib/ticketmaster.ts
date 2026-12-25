import { zonedTimeToUtc } from "@corkboard/shared";
import type { RawShow, Skipped } from "../types.js";
import { DEFAULT_SHOW_HOUR } from "./dates.js";
import { genresFromCatalogue } from "./itunes.js";
import { cleanText, headlinerFromTitle } from "./text.js";

/**
 * Ticketmaster Discovery API (free key: developer.ticketmaster.com, 5,000 calls/day).
 * Used for the rooms that sell through Ticketmaster: TD Coliseum, The Studio, and the
 * non-Philharmonic shows at FirstOntario Concert Hall.
 */

export interface TmImage {
    url: string;
    ratio?: string;
    width: number;
    height: number;
}

export interface TmEvent {
    id: string;
    name: string;
    url?: string;
    info?: string;
    pleaseNote?: string;
    images?: TmImage[];
    dates?: {
        start?: { localDate?: string; localTime?: string; dateTime?: string; timeTBA?: boolean; noSpecificTime?: boolean; dateTBA?: boolean; dateTBD?: boolean };
        status?: { code?: string };
    };
    classifications?: { segment?: { name?: string }; genre?: { name?: string }; subGenre?: { name?: string } }[];
    priceRanges?: { min?: number; max?: number }[];
    _embedded?: { attractions?: { name?: string }[] };
}

export interface TmResponse {
    _embedded?: { events?: TmEvent[] };
    page?: { totalPages?: number; number?: number };
}

/** Music events at a venue, soonest first. Classical is included: some concerts are filed under Arts & Theatre. */
export function ticketmasterEventsUrl(venueId: string, apiKey: string, page = 0): string {
    const q = new URLSearchParams({ venueId, classificationName: "music,classical", sort: "date,asc", size: "100", page: String(page), apikey: apiKey });
    return `https://app.ticketmaster.com/discovery/v2/events.json?${q}`;
}

/** The event code in a Ticketmaster ticket link (".../event/10006545891533EB"), upper-cased, or null. */
export function ticketmasterEventCode(url: string | null | undefined): string | null {
    const m = url?.match(/ticketmaster\.(?:ca|com)\/(?:[^?#]*\/)?event\/([0-9A-Za-z]+)/i);
    return m ? m[1]!.toUpperCase() : null;
}

/** Ticketmaster lists add-ons (parking, VIP upgrades) as events of their own. */
const ADD_ON = /\b(parking|upgrade|vip package|fan pass|court pass|photo experience|merch(andise)?)\b/i;

export function parseTicketmasterEvents(resp: TmResponse, opts: { now?: Date } = {}): { shows: RawShow[]; skipped: Skipped[] } {
    const cutoff = (opts.now ?? new Date()).getTime() - 6 * 3600_000;
    const shows: RawShow[] = [];
    const skipped: Skipped[] = [];
    for (const e of resp._embedded?.events ?? []) {
        const title = cleanText(e.name ?? "");
        if (!title) continue;
        if (ADD_ON.test(title)) {
            skipped.push({ title, reason: "ticket add-on, not a show" });
            continue;
        }
        const start = e.dates?.start;
        if (!start?.localDate || start.dateTBA || start.dateTBD) {
            skipped.push({ title, reason: "no date yet" });
            continue;
        }
        const timeTbd = Boolean(start.timeTBA || start.noSpecificTime || !start.localTime);
        let startsAt: Date;
        if (start.dateTime && !timeTbd) {
            startsAt = new Date(start.dateTime);
        } else {
            const [year, month, day] = start.localDate.split("-").map(Number) as [number, number, number];
            const [hour, minute] = timeTbd ? [DEFAULT_SHOW_HOUR, 0] : (start.localTime!.split(":").map(Number) as [number, number]);
            startsAt = zonedTimeToUtc({ year, month, day, hour, minute });
        }
        if (startsAt.getTime() < cutoff) {
            skipped.push({ title, reason: "in the past" });
            continue;
        }

        const attractions = (e._embedded?.attractions ?? []).map((a) => headlinerFromTitle(cleanText(a.name ?? ""))).filter(Boolean);
        const images = (e.images ?? []).filter((i) => i.ratio === "16_9").sort((a, b) => b.width - a.width);
        const prices = (e.priceRanges ?? []).flatMap((p) => [p.min, p.max]).filter((n): n is number => typeof n === "number");
        const c = e.classifications?.[0];

        shows.push({
            sourceKey: `tm:${e.id}`,
            title,
            startsAt,
            doorsAt: null,
            endsAt: null,
            description: cleanText(e.info ?? e.pleaseNote ?? "") || null,
            artists: attractions.length > 0 ? attractions : [headlinerFromTitle(title)],
            ticketUrl: e.url ?? null,
            sourceUrl: e.url ?? null,
            imageUrl: images[0]?.url ?? null,
            priceMin: prices.length ? Math.min(...prices) : null,
            priceMax: prices.length ? Math.max(...prices) : null,
            isFree: false,
            cancelled: e.dates?.status?.code === "cancelled",
            genres: [...new Set([...genresFromCatalogue(c?.genre?.name ?? null), ...genresFromCatalogue(c?.subGenre?.name ?? null)])],
            timeTbd,
        });
    }
    return { shows, skipped };
}

/** Every page of a venue's music events. */
export async function fetchTicketmasterEvents(venueId: string, apiKey: string, fetchJson: (url: string) => Promise<unknown>): Promise<TmResponse> {
    const events: TmEvent[] = [];
    for (let page = 0; page < 10; page++) {
        const resp = (await fetchJson(ticketmasterEventsUrl(venueId, apiKey, page))) as TmResponse;
        events.push(...(resp._embedded?.events ?? []));
        if ((resp.page?.totalPages ?? 1) <= page + 1) break;
    }
    return { _embedded: { events } };
}
