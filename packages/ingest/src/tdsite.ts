import { fetchCarbonhouseConcerts, type CarbonhouseConcerts } from "./lib/carbonhouse.js";
import { fetchTicketmasterEvents, parseTicketmasterEvents, ticketmasterEventCode } from "./lib/ticketmaster.js";
import type { FetchDeps, ParseResult, RawShow, Skipped } from "./types.js";

/**
 * TD Coliseum's website lists concerts in three rooms; Ticketmaster sells most of them.
 *
 * With TICKETMASTER_DISCOVERY_KEY set:
 *   TD Coliseum, The Studio      Ticketmaster only (it lists everything the website does, and more)
 *   FirstOntario Concert Hall    Ticketmaster + the website's shows sold elsewhere (the Hamilton
 *                                Philharmonic's own box office). Website listings whose ticket link
 *                                is a Ticketmaster event are skipped, so only a few pages are fetched.
 * Without a key: the website for all three rooms.
 *
 * If Ticketmaster fails, the three rooms fail for this run rather than falling back to the
 * website, which keys shows differently and would create duplicates.
 */

export const TD_SITE = "https://www.tdcoliseum.com/";

export const TD_ROOMS = {
    tdcoliseum: { page: "TD Coliseum", tmVenueId: "KovZpZAEdJEA" },
    concerthall: { page: "FirstOntario Concert Hall", tmVenueId: "KovZpa3B7e" },
    thestudio: { page: "The Studio", tmVenueId: "KovZpa3Bie" },
} as const;
export type TdRoom = keyof typeof TD_ROOMS;

interface TdSiteData {
    tm: Record<TdRoom, { shows: RawShow[]; skipped: Skipped[] }> | null;
    site: CarbonhouseConcerts | null;
    siteError: string | null;
}

// One fetch per run serves all three room scrapers (keyed by the run's fetch function).
const loading = new WeakMap<object, Promise<TdSiteData>>();

async function load(deps: FetchDeps): Promise<TdSiteData> {
    const key = deps.env.TICKETMASTER_DISCOVERY_KEY?.trim();
    let tm: TdSiteData["tm"] = null;
    const tmCodes = new Set<string>();
    if (key) {
        const rooms = {} as Record<TdRoom, { shows: RawShow[]; skipped: Skipped[] }>;
        for (const room of Object.keys(TD_ROOMS) as TdRoom[]) {
            rooms[room] = parseTicketmasterEvents(await fetchTicketmasterEvents(TD_ROOMS[room].tmVenueId, key, deps.fetchJson));
            for (const s of rooms[room].shows) {
                const code = ticketmasterEventCode(s.ticketUrl);
                if (code) tmCodes.add(code);
            }
        }
        tm = rooms;
    }

    let site: CarbonhouseConcerts | null = null;
    let siteError: string | null = null;
    try {
        site = await fetchCarbonhouseConcerts(TD_SITE, deps, {
            ...(tm ? { skip: (item) => tmCodes.has(ticketmasterEventCode(item.ticketUrl) ?? "") } : {}),
        });
    } catch (err) {
        siteError = err instanceof Error ? err.message : String(err);
    }
    return { tm, site, siteError };
}

/** The website's shows in one room. `report` lists failed pages and unknown rooms (once per run). */
function siteRoom(site: CarbonhouseConcerts, room: TdRoom, report: boolean): ParseResult {
    const page = TD_ROOMS[room].page.toLowerCase();
    const known = new Set(Object.values(TD_ROOMS).map((r) => r.page.toLowerCase()));
    const result: ParseResult = {
        shows: [],
        skipped: report ? site.failed.map((f) => ({ title: f.title, reason: `event page unavailable: ${f.error}` })) : [],
        // A failed page could be in any room.
        partial: site.failed.length > 0,
    };
    for (const d of site.details) {
        const venue = (d.venue ?? "").toLowerCase();
        if (venue === page) {
            result.shows.push(...d.shows);
            result.skipped.push(...d.skipped);
        } else if (report && !known.has(venue)) {
            for (const s of d.shows) result.skipped.push({ title: s.title, reason: `at a venue we don't list (${d.venue ?? "none given"})` });
        }
    }
    return result;
}

/** `extra` shows that don't start at the same moment as one of `base` (same room, same time = same show). */
export function addShowsNotIn(base: RawShow[], extra: RawShow[]): RawShow[] {
    const taken = new Set(base.map((s) => s.startsAt.getTime()));
    return [...base, ...extra.filter((s) => !taken.has(s.startsAt.getTime()))];
}

export async function scrapeTdRoom(deps: FetchDeps, room: TdRoom): Promise<ParseResult> {
    if (!loading.has(deps.fetchJson)) loading.set(deps.fetchJson, load(deps));
    const data = await loading.get(deps.fetchJson)!;
    const report = room === "concerthall"; // the one room that always reads the website

    if (data.tm) {
        const tm = data.tm[room];
        if (room !== "concerthall") return { ...tm, note: "via Ticketmaster" };
        if (!data.site) {
            return {
                shows: tm.shows,
                skipped: [...tm.skipped, { title: "(website shows: Hamilton Philharmonic etc.)", reason: `website unavailable: ${data.siteError}` }],
                partial: true,
                note: "via Ticketmaster; website unavailable",
            };
        }
        const own = siteRoom(data.site, room, report);
        return {
            shows: addShowsNotIn(tm.shows, own.shows),
            skipped: [...tm.skipped, ...own.skipped],
            partial: own.partial ?? false,
            note: "via Ticketmaster + website",
        };
    }

    if (!data.site) throw new Error(data.siteError ?? "TD Coliseum website unavailable");
    return { ...siteRoom(data.site, room, report), note: "via website (no Ticketmaster key)" };
}
