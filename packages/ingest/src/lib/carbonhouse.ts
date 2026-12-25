import * as cheerio from "cheerio";
import { zonedTimeToUtc } from "@corkboard/shared";
import type { RawShow, Skipped } from "../types.js";
import { DEFAULT_SHOW_HOUR, monthNumber, parseClock } from "./dates.js";
import { cleanText, headlinerFromTitle, htmlToText, splitNames } from "./text.js";

/**
 * Carbonhouse venue sites (the CMS behind many arenas, including TD Coliseum, which also lists
 * FirstOntario Concert Hall and The Studio). No API key needed:
 *
 *   /events/events_ajax/0?category=1&per_page=50   the "More Events" fragment, as a JSON string
 *                                                    of HTML: one .eventItem per event (date only)
 *   /events/detail/<slug>                            the event page: time, doors, venue, showings
 *
 * Category 1 is "Concerts" on TD Coliseum's site.
 */

export interface CarbonhouseListItem {
    url: string;
    title: string;
    imageUrl: string | null;
    /** The listing's "Buy Tickets" link (a Ticketmaster event, an orchestra box office...). */
    ticketUrl: string | null;
}

export function carbonhouseListUrl(siteUrl: string, category: number): string {
    return new URL(`/events/events_ajax/0?category=${category}&venue=0&team=0&per_page=100&came_from_page=event-list-page`, siteUrl).toString();
}

/** Event links from the listing fragment (already JSON-decoded), in listing order. */
export function parseCarbonhouseList(fragment: string, siteUrl: string): CarbonhouseListItem[] {
    const $ = cheerio.load(fragment);
    const items: CarbonhouseListItem[] = [];
    const seen = new Set<string>();
    $(".eventItem").each((_, el) => {
        const link = $(el).find("h3.title a").first();
        const href = link.attr("href");
        if (!href) return;
        const url = new URL(href, siteUrl).toString();
        if (seen.has(url)) return;
        seen.add(url);
        const img = $(el).find(".thumb img").first().attr("src");
        const tickets = $(el).find(".buttons a.tickets").first().attr("href")?.trim() || null;
        items.push({ url, title: cleanText(link.text()), imageUrl: img ? new URL(img, siteUrl).toString() : null, ticketUrl: tickets });
    });
    return items;
}

export interface CarbonhouseDetail {
    /** The room as the page names it ("TD Coliseum", "FirstOntario Concert Hall", "The Studio"). */
    venue: string | null;
    shows: RawShow[];
    skipped: Skipped[];
}

const PRESENTS = /^(.+?)\s+presents?$/i;
const WITH_SUPPORT = /^with\s+(?:special\s+guests?\s+)?(.+)$/i;

/**
 * One event page. Usually one show; events with several showings (a matinee and an evening)
 * give one show per showing, each keyed by the page's showing id.
 */
export function parseCarbonhouseDetail(
    html: string,
    pageUrl: string,
    opts: { now?: Date; listImageUrl?: string | null } = {},
): CarbonhouseDetail {
    const $ = cheerio.load(html);
    const cutoff = (opts.now ?? new Date()).getTime() - 6 * 3600_000;
    const title = cleanText($("h1.title").first().text());
    const tagline = cleanText($("h2.tagline").first().text());
    const skipped: Skipped[] = [];
    if (!title) return { venue: null, shows: [], skipped: [{ title: pageUrl, reason: "no title on event page" }] };

    const sidebar = (cls: string) => cleanText($(`.eventDetailList li.${cls} > span`).first().text());
    const venue = sidebar("sidebar_event_venue") || null;
    const dateText = sidebar("sidebar_event_date"); // "March 20 , 2027"
    const startsText = sidebar("sidebar_event_starts"); // "6:30 PM"
    const doorsText = sidebar("sidebar_doors_open"); // "5:30 PM", "6:30PM", "90 minutes before show time"
    const flag = cleanText($(".event_flag").first().attr("data-text") ?? $(".event_flag").first().text());
    const cancelled = /cancel/i.test(flag);

    const ticketFallback = $(".rightBreakout .buttons a.tickets").first().attr("href") ?? null;
    const imageUrl = $('meta[property="og:image"]').attr("content") ?? opts.listImageUrl ?? null;

    const descriptionHtml = $(".event_description").first().html() ?? "";
    const bodyLines = htmlToText(descriptionHtml).split("\n").filter(Boolean);
    const supportMatch = bodyLines[0]?.match(WITH_SUPPORT);
    const support = supportMatch ? splitNames(supportMatch[1]!) : [];

    // Who's playing: "Hamilton Philharmonic Orchestra Presents" + a programme title means the
    // presenter is the performer; "Natalie MacMaster with the Hamilton Phil" names both.
    const presenter = tagline.match(PRESENTS)?.[1] ?? null;
    const withIdx = title.search(/\s+with\s+/i);
    let artists: string[];
    if (withIdx > 0) {
        artists = [cleanText(title.slice(0, withIdx)), ...(presenter ? [presenter] : splitNames(title.slice(withIdx).replace(/^\s+with\s+/i, "")))];
    } else {
        artists = [presenter ?? headlinerFromTitle(title)];
    }
    artists.push(...support);

    const description = [presenter ? null : tagline || null, ...bodyLines].filter(Boolean).join("\n") || null;

    const yearFromSidebar = Number(dateText.match(/(\d{4})/)?.[1]) || null;
    const parseDay = (text: string, fallbackYear: number | null) => {
        const m = text.match(/([A-Za-z]{3,})\.?\s+(\d{1,2})(?:\s*,\s*(\d{4}))?/);
        if (!m) return null;
        const month = monthNumber(m[1]!);
        const year = m[3] ? Number(m[3]) : fallbackYear;
        if (!month || !year) return null;
        return { year, month, day: Number(m[2]) };
    };

    interface Showing {
        key: string;
        day: { year: number; month: number; day: number };
        clock: { hour: number; minute: number } | null;
        ticketUrl: string | null;
    }
    const showings: Showing[] = [];
    $(".event_showings .listItem").each((_, el) => {
        const id = $(el).attr("id") ?? "";
        const button = $(el).find("a.tickets").first();
        // The button title has the full date: "Buy Tickets for June 26 2027 at 2:00 PM".
        const buttonTitle = button.attr("title") ?? "";
        const fromButton = buttonTitle.match(/for\s+([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})/);
        const day = fromButton
            ? parseDay(`${fromButton[1]} ${fromButton[2]}, ${fromButton[3]}`, null)
            : parseDay(cleanText($(el).find(".showings_date").text()), yearFromSidebar);
        if (!day || !id) return;
        const clock = parseClock(cleanText($(el).find(".time").text())) ?? parseClock(buttonTitle);
        showings.push({ key: id, day, clock, ticketUrl: button.attr("href")?.trim() ?? ticketFallback });
    });
    if (showings.length === 0) {
        const day = parseDay(dateText, null);
        if (day) showings.push({ key: "main", day, clock: parseClock(startsText), ticketUrl: ticketFallback });
    }
    if (showings.length === 0) {
        return { venue, shows: [], skipped: [{ title, reason: `unreadable date "${dateText}"` }] };
    }

    const slug = new URL(pageUrl).pathname.split("/").filter(Boolean).pop() ?? title;
    const doorsClock = showings.length === 1 ? parseClock(doorsText) : null;
    const shows: RawShow[] = [];
    for (const s of showings) {
        const startClock = s.clock ?? { hour: DEFAULT_SHOW_HOUR, minute: 0 };
        const startsAt = zonedTimeToUtc({ ...s.day, ...startClock });
        if (startsAt.getTime() < cutoff) {
            skipped.push({ title, reason: "in the past" });
            continue;
        }
        const doorsAt = doorsClock ? zonedTimeToUtc({ ...s.day, ...doorsClock }) : null;
        shows.push({
            sourceKey: `ch:${slug}${showings.length > 1 ? `:${s.key}` : ""}`,
            title,
            startsAt,
            doorsAt: doorsAt && doorsAt.getTime() < startsAt.getTime() ? doorsAt : null,
            endsAt: null,
            description,
            artists,
            ticketUrl: s.ticketUrl,
            sourceUrl: pageUrl,
            imageUrl: imageUrl ? new URL(imageUrl, pageUrl).toString() : null,
            priceMin: null,
            priceMax: null,
            isFree: false,
            cancelled,
            genres: [],
            timeTbd: s.clock === null,
        });
    }
    return { venue, shows, skipped };
}

export interface CarbonhouseConcerts {
    details: CarbonhouseDetail[];
    /** Listed events whose page couldn't be fetched (the result is partial when any are here). */
    failed: { title: string; error: string }[];
}

/**
 * Fetches the concert listing, then each event page one at a time. A page that fails is
 * reported rather than failing the whole scrape; after two failures in a row (the CDN is
 * rate-limiting us) the remaining pages are left for the next run.
 */
export async function fetchCarbonhouseConcerts(
    siteUrl: string,
    http: { fetchText: (url: string) => Promise<string>; fetchJson: (url: string) => Promise<unknown> },
    opts: { category?: number; now?: Date; skip?: (item: CarbonhouseListItem) => boolean } = {},
): Promise<CarbonhouseConcerts> {
    // The JSON is one string of HTML.
    const fragment = await http.fetchJson(carbonhouseListUrl(siteUrl, opts.category ?? 1));
    if (typeof fragment !== "string") throw new Error("Carbonhouse listing: expected a JSON string of HTML");
    // Events another source already covers don't need their page fetched.
    const items = parseCarbonhouseList(fragment, siteUrl).filter((item) => !opts.skip?.(item));

    const result: CarbonhouseConcerts = { details: [], failed: [] };
    let failuresInARow = 0;
    for (const item of items) {
        if (failuresInARow >= 2) {
            result.failed.push({ title: item.title, error: "not fetched (site is rate-limiting; next run)" });
            continue;
        }
        try {
            const html = await http.fetchText(item.url);
            result.details.push(parseCarbonhouseDetail(html, item.url, { listImageUrl: item.imageUrl, ...(opts.now ? { now: opts.now } : {}) }));
            failuresInARow = 0;
        } catch (err) {
            failuresInARow++;
            result.failed.push({ title: item.title, error: err instanceof Error ? err.message : String(err) });
        }
    }
    if (result.details.length === 0 && result.failed.length > 0) {
        throw new Error(`no event pages could be fetched (${result.failed[0]!.error})`);
    }
    return result;
}
