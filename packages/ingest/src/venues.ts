import { scrapeTdRoom, TD_SITE } from "./tdsite.js";
import { parseMcIntyreEventPage } from "./lib/mcintyre.js";
import { fetchTribeEvents, parseTribeEvents } from "./lib/tribe.js";
import { parseSquarespaceListings } from "./lib/squarespace.js";
import type { Scraper, VenueInfo } from "./types.js";

/** Bridgeworks is mixed-use: skip comedy, wrestling ("4PM BELL"), fairs and markets. */
export const BRIDGEWORKS_EXCLUDE = /\bcomedy\b|\bcomedian\b|book fair|record show|\bmarket\b|\blucha\b|wrestling|\bBELL\b/i;

/** McIntyre categories that count as music. */
export const MCINTYRE_MUSIC_CATEGORIES = ["Concerts", "Live Music", "Tribute", "Music"];

const CONCERT_HALL: Omit<VenueInfo, "id" | "name"> = {
    address: "1 Summers Ln, Hamilton, ON L8P 4S8",
    latitude: 43.256288,
    longitude: -79.871726,
    websiteUrl: TD_SITE,
};

/**
 * The venues we scrape. Ids match the v1 database and supabase/seed.sql; the ingest run
 * creates the venue row from this info if it doesn't exist yet.
 */
export const SCRAPERS: Scraper[] = [
    {
        key: "mills",
        venue: {
            id: "f35b17ff-ab6a-4e42-9a6c-2688e341e945",
            name: "Mills Hardware",
            address: "95 King St E, Hamilton, ON L8N 1A9",
            latitude: 43.255858,
            longitude: -79.866035,
            websiteUrl: "https://www.millshardware.ca/",
        },
        scrape: async ({ fetchText }) => {
            const pageUrl = "https://www.millshardware.ca/";
            return parseSquarespaceListings(await fetchText(pageUrl), { pageUrl });
        },
    },
    {
        key: "bridgeworks",
        venue: {
            id: "22411a86-1b39-442c-8af8-991197838b20",
            name: "Bridgeworks",
            address: "200 Caroline St N, Hamilton, ON L8R 0A6",
            latitude: 43.264629,
            longitude: -79.872438,
            websiteUrl: "https://bridgeworks.ca/",
        },
        scrape: async ({ fetchText }) => {
            const pageUrl = "https://bridgeworks.ca/";
            return parseSquarespaceListings(await fetchText(pageUrl), { pageUrl, exclude: BRIDGEWORKS_EXCLUDE });
        },
    },
    {
        key: "corktown",
        venue: {
            id: "204cc1c3-e141-4ba1-9e3f-bde3763149d2",
            name: "Corktown Pub",
            address: "175 Young St, Hamilton, ON L8N 1V7",
            latitude: 43.249802,
            longitude: -79.864333,
            websiteUrl: "https://corktownpub.ca/",
        },
        scrape: async ({ fetchJson }) =>
            parseTribeEvents(await fetchTribeEvents("https://corktownpub.ca/", fetchJson), { stripStageSuffix: true }),
    },
    {
        key: "mcintyre",
        venue: {
            id: "723b7d62-f384-4153-9a55-d24de06caa45",
            name: "McIntyre Performing Arts Centre",
            address: "135 Fennell Ave W, Hamilton, ON L9C 0E5",
            latitude: 43.23912,
            longitude: -79.885212,
            websiteUrl: "https://mcintyrepac.ca/",
        },
        scrape: async ({ fetchJson, fetchText }) => {
            const result = parseTribeEvents(await fetchTribeEvents("https://mcintyrepac.ca/", fetchJson), {
                includeCategories: MCINTYRE_MUSIC_CATEGORIES,
            });
            // Prices and the box-office link are only on each event's page (a few music shows per run).
            for (const show of result.shows) {
                if (!show.sourceUrl) continue;
                const page = parseMcIntyreEventPage(await fetchText(show.sourceUrl));
                show.priceMin = page.priceMin;
                show.priceMax = page.priceMax;
                show.isFree = page.isFree;
                show.ticketUrl = page.ticketUrl ?? show.ticketUrl;
            }
            return result;
        },
    },
    {
        key: "tdcoliseum",
        venue: {
            id: "0be4dbff-0b61-485a-b605-ff34e00787fa",
            name: "TD Coliseum",
            address: "101 York Blvd, Hamilton, ON L8R 3L4",
            latitude: 43.259095,
            longitude: -79.872196,
            websiteUrl: TD_SITE,
        },
        scrape: (deps) => scrapeTdRoom(deps, "tdcoliseum"),
    },
    {
        key: "concerthall",
        // "Hamilton Place" in v1 (renamed); same id.
        venue: { id: "1154dd33-674e-4494-afac-594968579624", name: "FirstOntario Concert Hall", ...CONCERT_HALL },
        scrape: (deps) => scrapeTdRoom(deps, "concerthall"),
    },
    {
        key: "thestudio",
        venue: { id: "b52b7b75-a4be-45ed-aa21-609d82bb7766", name: "The Studio at FirstOntario Concert Hall", ...CONCERT_HALL },
        scrape: (deps) => scrapeTdRoom(deps, "thestudio"),
    },
];
