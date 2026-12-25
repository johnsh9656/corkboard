import type { ParseResult, RawShow, Skipped } from "../types.js";
import { cleanText, htmlToText, parsePrices } from "./text.js";

/** The parts of The Events Calendar's REST API (/wp-json/tribe/events/v1/events) we use. */
export interface TribeResponse {
    events?: TribeEvent[];
    total_pages?: number;
    next_rest_url?: string;
}

export interface TribeEvent {
    id: number;
    url?: string;
    title?: string;
    description?: string;
    excerpt?: string;
    image?: { url?: string } | false;
    all_day?: boolean;
    utc_start_date?: string;
    utc_end_date?: string;
    cost?: string;
    cost_details?: { values?: (string | number)[] };
    website?: string;
    categories?: { name?: string; slug?: string }[];
}

export interface TribeOptions {
    /** If set, only events in one of these category names are kept (case-insensitive). */
    includeCategories?: string[];
    /** Strips a trailing stage name: "Fur! — NYE Celebration — Upstairs Stage" -> "Fur! — NYE Celebration". */
    stripStageSuffix?: boolean;
    now?: Date;
}

/** "2027-01-01 01:00:00" (UTC, as the API returns it) -> Date. */
function parseUtc(s: string | undefined): Date | null {
    if (!s) return null;
    const d = new Date(`${s.replace(" ", "T")}Z`);
    return Number.isNaN(d.getTime()) ? null : d;
}

function absoluteUrl(s: string | undefined): string | null {
    const t = cleanText(s ?? "");
    if (!t) return null;
    return /^https?:\/\//i.test(t) ? t : `https://${t.replace(/^\/+/, "")}`;
}

/** Title segments split on em/en dashes: "DREAMER – The Authentic Supertramp Experience". */
const DASH_SPLIT = /\s+[—–]\s+/;

export function parseTribeEvents(responses: TribeResponse[], opts: TribeOptions = {}): ParseResult {
    const cutoff = (opts.now ?? new Date()).getTime() - 6 * 3600_000;
    const include = opts.includeCategories?.map((c) => c.toLowerCase());
    const shows: RawShow[] = [];
    const skipped: Skipped[] = [];

    for (const event of responses.flatMap((r) => r.events ?? [])) {
        let title = htmlToText(event.title ?? "");
        if (opts.stripStageSuffix) title = title.replace(/\s+[—–-]\s+[^—–]*\bstage\s*$/i, "").trim();
        if (!title) continue;

        const startsAt = parseUtc(event.utc_start_date);
        if (!startsAt) {
            skipped.push({ title, reason: "no start time" });
            continue;
        }
        if (event.all_day) {
            skipped.push({ title, reason: "all-day listing (closures, notices)" });
            continue;
        }
        if (startsAt.getTime() < cutoff) {
            skipped.push({ title, reason: "in the past" });
            continue;
        }
        const categories = (event.categories ?? []).map((c) => cleanText(c.name ?? "")).filter(Boolean);
        if (include && !categories.some((c) => include.includes(c.toLowerCase()))) {
            skipped.push({ title, reason: `category not music (${categories.join(", ") || "none"})` });
            continue;
        }

        const endsAt = parseUtc(event.utc_end_date);
        const costValues = (event.cost_details?.values ?? []).map(Number).filter((n) => Number.isFinite(n));
        const price =
            costValues.length > 0
                ? { priceMin: Math.min(...costValues), priceMax: Math.max(...costValues), isFree: Math.max(...costValues) === 0 }
                : parsePrices([event.cost ?? ""]);
        const description = htmlToText(event.description ?? "") || null;
        const image = event.image && typeof event.image === "object" ? event.image.url ?? null : null;

        shows.push({
            sourceKey: `tribe:${event.id}`,
            title,
            startsAt,
            doorsAt: null,
            endsAt: endsAt && endsAt > startsAt ? endsAt : null,
            timeTbd: false,
            description,
            // The first dash segment is usually the act ("Fur!", "DREAMER").
            artists: [title.split(DASH_SPLIT)[0]!.trim()],
            ticketUrl: absoluteUrl(event.website) ?? event.url ?? null,
            sourceUrl: event.url ?? null,
            imageUrl: image,
            priceMin: price.priceMin,
            priceMax: price.priceMax,
            isFree: price.isFree,
            cancelled: false,
            genres: [],
        });
    }
    return { shows, skipped };
}

/** Fetches every page of upcoming events from a site running The Events Calendar. */
export async function fetchTribeEvents(
    siteUrl: string,
    fetchJson: (url: string) => Promise<unknown>,
    maxPages = 10,
): Promise<TribeResponse[]> {
    const pages: TribeResponse[] = [];
    let url: string | undefined = new URL("/wp-json/tribe/events/v1/events?per_page=50", siteUrl).toString();
    while (url && pages.length < maxPages) {
        const page = (await fetchJson(url)) as TribeResponse;
        pages.push(page);
        url = page.next_rest_url;
    }
    return pages;
}
