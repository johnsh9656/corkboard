/**
 * Fixture tests: saved venue pages (test/fixtures, refreshed with `pnpm ingest:fixtures`)
 * parsed with "now" set to when they were captured. When a site changes, refresh the
 * fixtures and update these expectations; a failure here means the parser, not the site.
 */
import { describe, expect, it } from "vitest";
import { fetchCarbonhouseConcerts, parseCarbonhouseDetail, parseCarbonhouseList } from "../src/lib/carbonhouse.js";
import { parseMcIntyreEventPage } from "../src/lib/mcintyre.js";
import { parseSquarespaceListings } from "../src/lib/squarespace.js";
import { parseTribeEvents, type TribeResponse } from "../src/lib/tribe.js";
import { parseTicketmasterEvents, ticketmasterEventCode, type TmResponse } from "../src/lib/ticketmaster.js";
import { toPayload } from "../src/normalize.js";
import { addShowsNotIn, scrapeTdRoom, TD_ROOMS } from "../src/tdsite.js";
import type { RawShow } from "../src/types.js";
import { BRIDGEWORKS_EXCLUDE, MCINTYRE_MUSIC_CATEGORIES } from "../src/venues.js";
import { CAPTURED_AT, fixture, fixtureJson, toronto } from "./helpers.js";

const now = CAPTURED_AT;

describe("Mills Hardware (Squarespace)", () => {
    const { shows, skipped } = parseSquarespaceListings(fixture("mills.html"), { pageUrl: "https://www.millshardware.ca/", now });

    it("finds every listing", () => {
        expect(shows).toHaveLength(12);
        expect(skipped).toEqual([]);
    });

    it("reads title, times, price, ticket link and flyer", () => {
        const s = shows[0]!;
        expect(s.title).toBe("Dave Gunning");
        expect(toronto(s.startsAt)).toBe("2027-01-22 20:00");
        expect(toronto(s.doorsAt)).toBe("2027-01-22 19:00");
        expect(s.priceMin).toBe(35);
        expect(s.ticketUrl).toBe("https://tixr.com/e/216780");
        expect(s.imageUrl).toMatch(/^https:\/\/images\.squarespace-cdn\.com\//);
        expect(s.sourceKey).toBe("2027-01-22:dave-gunning");
    });

    it("splits support acts into the lineup", () => {
        const s = shows.find((x) => x.title === "Jay Willow")!;
        expect(s.artists).toEqual(["Jay Willow", "MOONRIIVR", "Emma Whale"]);
    });
});

describe("Bridgeworks (Squarespace)", () => {
    const { shows, skipped } = parseSquarespaceListings(fixture("bridgeworks.html"), {
        pageUrl: "https://bridgeworks.ca/",
        exclude: BRIDGEWORKS_EXCLUDE,
        now,
    });

    it("keeps music listings and skips the rest", () => {
        expect(shows).toHaveLength(13);
        expect(skipped.filter((s) => s.reason.startsWith("excluded"))).toHaveLength(8);
        expect(shows.some((s) => /comedy over wine/i.test(s.description ?? ""))).toBe(false);
    });

    it("uses the heading as the title even when an eyebrow line comes first", () => {
        const s = shows.find((x) => x.title === "Hotel Mira")!;
        expect(s.artists).toEqual(["Hotel Mira", "CON THE ARTIST"]);
        expect(s.description).toContain("FEAR OF CHANGE TOUR");
    });

    it("takes each flyer from the image block just before the listing", () => {
        expect(shows.every((x) => x.imageUrl !== null)).toBe(true);
        expect(shows.find((x) => x.title === "Hotel Mira")!.imageUrl).toMatch(/\/Hotel\+Mira\.jpg$/);
        expect(shows.find((x) => x.artists[0] === "THE 99s")!.imageUrl).toMatch(/\/The99s\.jpg$/);
    });

    it("names the performer from 'Featuring music from' and flags missing times", () => {
        const s = shows.find((x) => x.artists[0] === "THE 99s")!;
        expect(s.title).toBe("Because Brrr Craft Beer Sessions");
        expect(s.timeTbd).toBe(true);
        expect(toronto(s.startsAt)).toBe("2027-02-26 20:00");
    });
});

describe("Corktown Pub (The Events Calendar API)", () => {
    const { shows } = parseTribeEvents([fixtureJson<TribeResponse>("corktown.json")], { stripStageSuffix: true, now });

    it("strips the stage name and decodes entities", () => {
        expect(shows.map((s) => s.title)).toEqual(["Fur! — NYE Celebration", "NYE Without the E — A New Year’s Emo Night"]);
        expect(shows[0]!.artists).toEqual(["Fur!"]);
        expect(toronto(shows[0]!.startsAt)).toBe("2026-12-31 20:00");
        expect(shows[0]!.sourceKey).toMatch(/^tribe:\d+$/);
        expect(shows[0]!.ticketUrl).toMatch(/^https:\/\/www\.eventbrite\.com\//);
    });
});

describe("McIntyre (The Events Calendar API)", () => {
    const { shows, skipped } = parseTribeEvents([fixtureJson<TribeResponse>("mcintyre.json")], {
        includeCategories: MCINTYRE_MUSIC_CATEGORIES,
        now,
    });

    it("keeps concerts and skips dance and comedy", () => {
        expect(shows.map((s) => s.title)).toEqual([
            "DREAMER – The Authentic Supertramp Experience",
            "The Shoop Shoop Show – The Cher Collection",
            "Hotel California",
            "Niagara Pink Floyd",
        ]);
        expect(skipped.map((s) => s.reason)).toEqual(expect.arrayContaining([expect.stringMatching(/Comedy/)]));
        expect(toronto(shows[0]!.startsAt)).toBe("2027-01-15 20:00");
        expect(toronto(shows[0]!.endsAt)).toBe("2027-01-15 22:00");
    });
});

describe("McIntyre event page", () => {
    it("reads the price range and the box-office link", () => {
        expect(parseMcIntyreEventPage(fixture("mcintyre-event.html"))).toEqual({
            priceMin: 49,
            priceMax: 62,
            isFree: false,
            ticketUrl: "https://ci.ovationtix.com/36734/production/1290244?promo=HOLIDAY",
        });
    });
});

describe("TD Coliseum site (Carbonhouse)", () => {
    const TD = "https://www.tdcoliseum.com/";
    const detail = (slug: string) => parseCarbonhouseDetail(fixture(`td/${slug}.html`), `${TD}events/detail/${slug}`, { now });

    it("lists every concert from the listing fragment", () => {
        const items = parseCarbonhouseList(fixtureJson<string>("td/list.json"), TD);
        expect(items).toHaveLength(23);
        expect(items.map((i) => i.url)).toContain(`${TD}events/detail/nickelback27`);
        expect(items.every((i) => i.imageUrl?.startsWith(`${TD}assets/`))).toBe(true);
    });

    it("reads time, doors, room, ticket link, flyer and support acts", () => {
        const { venue, shows } = detail("nickelback27");
        expect(venue).toBe("TD Coliseum");
        expect(shows).toHaveLength(1);
        const s = shows[0]!;
        expect(s.sourceKey).toBe("ch:nickelback27");
        expect(toronto(s.startsAt)).toBe("2027-03-20 18:30");
        expect(toronto(s.doorsAt)).toBe("2027-03-20 17:30");
        expect(s.artists).toEqual(["Nickelback", "Don Broco", "The Props"]);
        expect(s.description).toMatch(/^EVERYTHING UNDER THE SON TOUR\n/);
        expect(s.ticketUrl).toMatch(/^http:\/\/www\.ticketmaster\.com\/event\//);
        expect(s.imageUrl).toMatch(/Nickleback.*\.jpg$/);
    });

    it("makes one show per showing", () => {
        const { shows } = detail("kpdh27");
        expect(shows.map((s) => [s.sourceKey, toronto(s.startsAt)])).toEqual([
            ["ch:kpdh27:showing_298", "2027-06-26 14:00"],
            ["ch:kpdh27:showing_299", "2027-06-26 19:30"],
        ]);
        expect(shows.every((s) => s.doorsAt === null)).toBe(true); // "90 minutes before show time"
    });

    it("names the presenting orchestra as the performer", () => {
        expect(detail("hpo160127-1").shows[0]!.artists).toEqual(["Hamilton Philharmonic Orchestra"]);
        const both = detail("hpo060327");
        expect(both.venue).toBe("FirstOntario Concert Hall");
        expect(both.shows[0]!.artists).toEqual(["Natalie MacMaster", "Hamilton Philharmonic Orchestra"]);
        expect(toPayload(both.shows[0]!).genres).toContain("classical");
    });

    it("keeps what it could fetch and stops after two failed pages in a row", async () => {
        const requested: string[] = [];
        const http = {
            fetchJson: async () => fixtureJson<string>("td/list.json"),
            fetchText: async (url: string) => {
                requested.push(url);
                if (url.endsWith("/nickelback27")) return fixture("td/nickelback27.html");
                if (requested.length <= 1) return fixture("td/kpdh27.html");
                throw new Error("HTTP 406");
            },
        };
        const { details, failed } = await fetchCarbonhouseConcerts(TD, http, { now });
        expect(details).toHaveLength(1);
        expect(requested).toHaveLength(3); // one success, two failures, then it stops asking
        expect(failed).toHaveLength(22);
        expect(failed.at(-1)!.error).toMatch(/rate-limiting/);
    });

    it("takes the performer from a 'Name: Show title' title", () => {
        const { venue, shows } = detail("meatloaf27");
        expect(venue).toBe("The Studio");
        expect(shows[0]!.artists).toEqual(["Peter Young"]);
    });
});

describe("Ticketmaster Discovery API", () => {
    const td = parseTicketmasterEvents(fixtureJson<TmResponse>("td/tm-tdcoliseum.json"), { now });

    it("reads lineup, time, the largest 16:9 image and genres", () => {
        expect(td.shows).toHaveLength(11);
        const s = td.shows.find((x) => x.title.startsWith("Nickelback"))!;
        expect(s.sourceKey).toMatch(/^tm:\w+$/);
        expect(s.artists).toEqual(["Nickelback", "Don Broco", "The Props"]);
        expect(toronto(s.startsAt)).toBe("2027-03-20 18:30");
        expect(s.imageUrl).toMatch(/^https:\/\/s1\.ticketm\.net\//);
        expect(s.genres).toContain("rock");
        expect(ticketmasterEventCode(s.ticketUrl)).toBe("10006545891533EB");
    });

    it("trims tour names out of attraction names", () => {
        const studio = parseTicketmasterEvents(fixtureJson<TmResponse>("td/tm-thestudio.json"), { now });
        expect(studio.shows.find((x) => x.title.startsWith("REVISITED"))!.artists).toEqual(["REVISITED"]);
    });

    it("matches the website's ticket links to Ticketmaster event codes", () => {
        expect(ticketmasterEventCode("http://www.ticketmaster.com/event/10006545891533EB?CAMEFROM=X&brand=Y")).toBe("10006545891533EB");
        expect(ticketmasterEventCode("https://www.ticketmaster.ca/abba-revisited-hamilton-ontario-03-06-2027/event/100064bACA52E01B")).toBe("100064BACA52E01B");
        expect(ticketmasterEventCode("https://www.ticketmaster.ca/search?q=hamilton")).toBeNull();
        expect(ticketmasterEventCode("https://hamiltonphilharmonic.my.salesforce-sites.com/ticket/")).toBeNull();
    });
});

describe("TD Coliseum rooms (Ticketmaster + website)", () => {
    const TD = "https://www.tdcoliseum.com/";
    const tmFixture = (url: string) => {
        const room = Object.entries(TD_ROOMS).find(([, r]) => url.includes(`venueId=${r.tmVenueId}`))?.[0];
        return fixtureJson<TmResponse>(`td/tm-${room}.json`);
    };
    const makeDeps = (withKey: boolean, requested: string[]) => ({
        env: withKey ? { TICKETMASTER_DISCOVERY_KEY: "test-key" } : {},
        fetchJson: async (url: string) => (url.includes("ticketmaster.com") ? tmFixture(url) : fixtureJson<string>("td/list.json")),
        fetchText: async (url: string) => {
            requested.push(url.replace(`${TD}events/detail/`, ""));
            const slug = url.split("/").pop()!;
            if (["hpo060327", "hpo160127-1", "kpdh27", "nickelback27", "meatloaf27"].includes(slug)) return fixture(`td/${slug}.html`);
            throw new Error("HTTP 404");
        },
    });

    it("uses Ticketmaster for TD Coliseum and The Studio, and only fetches pages it doesn't sell", async () => {
        const requested: string[] = [];
        const deps = makeDeps(true, requested);
        const td = await scrapeTdRoom(deps, "tdcoliseum");
        expect(td.note).toBe("via Ticketmaster");
        expect(td.shows.every((s) => s.sourceKey.startsWith("tm:"))).toBe(true);
        expect(td.shows).toHaveLength(11);
        expect((await scrapeTdRoom(deps, "thestudio")).shows.length).toBeGreaterThanOrEqual(5);
        // Ticketmaster-linked listings (Nickelback, Hilary Duff...) are never fetched from the website.
        expect(requested).not.toContain("nickelback27");
        expect(requested).toContain("hpo060327");
        expect(requested.length).toBeLessThanOrEqual(8);
    });

    it("adds the Philharmonic's own box-office shows to the Concert Hall", async () => {
        const hall = await scrapeTdRoom(makeDeps(true, []), "concerthall");
        const titles = hall.shows.map((s) => s.title);
        expect(titles).toContain("Natalie MacMaster with the Hamilton Phil"); // website
        expect(titles.some((t) => t.startsWith("Amanda Marshall"))).toBe(true); // Ticketmaster
        expect(hall.shows.filter((s) => s.title.startsWith("Amanda Marshall"))).toHaveLength(1);
        expect(hall.partial).toBe(true); // some website pages failed in this fake: no cancellations
    });

    it("falls back to the website for every room without a key", async () => {
        const td = await scrapeTdRoom(makeDeps(false, []), "tdcoliseum");
        expect(td.note).toMatch(/website/);
        expect(td.shows.every((s) => s.sourceKey.startsWith("ch:"))).toBe(true);
    });

    it("treats shows at the same start time as the same show", () => {
        const base = td0("tm:1", "2030-01-01T00:00:00Z");
        expect(addShowsNotIn([base], [td0("ch:a", "2030-01-01T00:00:00Z"), td0("ch:b", "2030-01-02T00:00:00Z")]).map((s) => s.sourceKey)).toEqual(["tm:1", "ch:b"]);
    });
});

function td0(sourceKey: string, iso: string): RawShow {
    return {
        sourceKey, title: sourceKey, startsAt: new Date(iso), doorsAt: null, endsAt: null, description: null, artists: [],
        ticketUrl: null, sourceUrl: null, imageUrl: null, priceMin: null, priceMax: null, isFree: false, cancelled: false, genres: [], timeTbd: false,
    };
}

describe("toPayload", () => {
    it("adds detected genres, dedupes artists and uses ISO times", () => {
        const { shows } = parseTribeEvents([fixtureJson<TribeResponse>("corktown.json")], { stripStageSuffix: true, now });
        const p = toPayload(shows[1]!);
        expect(p.genres).toContain("emo");
        expect(p.starts_at).toBe("2027-01-01T02:00:00.000Z");
        expect(p.artists).toEqual(["NYE Without the E"]);
    });
});
