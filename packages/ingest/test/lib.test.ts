import { describe, expect, it } from "vitest";
import { detectGenres, zonedTimeToUtc } from "@corkboard/shared";
import { enrichShows, memoryLookupStore } from "../src/enrich.js";
import { parseClock, parseListingDateLine } from "../src/lib/dates.js";
import { artistNameKey, genresFromCatalogue, isComedyGenre, pickItunesGenre } from "../src/lib/itunes.js";
import { headlinerFromTitle, parsePrices, slugify, splitNames } from "../src/lib/text.js";
import type { RawShow } from "../src/types.js";
import { toronto } from "./helpers.js";

describe("zonedTimeToUtc", () => {
    it("uses EST in winter and EDT in summer, regardless of the machine's time zone", () => {
        expect(zonedTimeToUtc({ year: 2027, month: 1, day: 22, hour: 20, minute: 0 }).toISOString()).toBe("2027-01-23T01:00:00.000Z");
        expect(zonedTimeToUtc({ year: 2027, month: 7, day: 9, hour: 20, minute: 0 }).toISOString()).toBe("2027-07-10T00:00:00.000Z");
    });

    it("handles the day clocks spring forward", () => {
        // 2027-03-14: 2:00 EST jumps to 3:00 EDT. 20:00 that evening is EDT.
        expect(zonedTimeToUtc({ year: 2027, month: 3, day: 14, hour: 20, minute: 0 }).toISOString()).toBe("2027-03-15T00:00:00.000Z");
    });
});

describe("parseListingDateLine", () => {
    it.each([
        ["FRI JAN 22, 2027 • 7PM DOORS, 8PM SHOW", "2027-01-22 20:00", "2027-01-22 19:00", null, false],
        ["SAT MAR 6, 2027 • 7PM DOORS, 7:30PM SHOW", "2027-03-06 19:30", "2027-03-06 19:00", null, false],
        ["FRI JAN 22, 2027 • 6PM / 8:30PM", "2027-01-22 18:00", null, null, false],
        ["SAT FEB 20, 2027 • 3PM DOORS, 4PM BELL", "2027-02-20 16:00", "2027-02-20 15:00", null, false],
        ["SAT MAR 20, 2027 • 10:30AM - 4:00PM", "2027-03-20 10:30", null, "2027-03-20 16:00", false],
        ["SAT MAY 29, 2027 • 5PM VIP DOORS, 6PM DOOR, 7PM SHOW", "2027-05-29 19:00", "2027-05-29 18:00", null, false],
        ["THU JUNE 10, 2027", "2027-06-10 20:00", null, null, true],
        ["FRI FEB 13 2026 • 7PM DOOR, 8PM SHOW", "2026-02-13 20:00", "2026-02-13 19:00", null, false],
    ])("%s", (line, starts, doors, ends, tbd) => {
        const t = parseListingDateLine(line);
        expect(t).not.toBeNull();
        expect(toronto(t!.startsAt)).toBe(starts);
        expect(toronto(t!.doorsAt)).toBe(doors);
        expect(toronto(t!.endsAt)).toBe(ends);
        expect(t!.timeTbd).toBe(tbd);
    });

    it("returns null for lines that aren't dates", () => {
        expect(parseListingDateLine("General Admission | 19+")).toBeNull();
        expect(parseListingDateLine("with Josh Stumpf")).toBeNull();
    });
});

describe("parsePrices", () => {
    it("reads single prices, ranges and multiple tiers", () => {
        expect(parsePrices(["$35 (+SC/HST) Advance"])).toEqual({ priceMin: 35, priceMax: 35, isFree: false });
        expect(parsePrices(["$69.50-$73.40 (+SC/HST) Advance"])).toEqual({ priceMin: 69.5, priceMax: 73.4, isFree: false });
        expect(parsePrices(["$40 Advance", "$60 Advance + Meet & Greet"])).toEqual({ priceMin: 40, priceMax: 60, isFree: false });
    });

    it("recognises free shows and unknown prices", () => {
        expect(parsePrices(["FREE WITH RSVP"])).toEqual({ priceMin: null, priceMax: null, isFree: true });
        expect(parsePrices(["General Admission | 19+"])).toEqual({ priceMin: null, priceMax: null, isFree: false });
    });
});

describe("splitNames / slugify", () => {
    it("splits support acts on +, commas and ampersands", () => {
        expect(splitNames("MOONRIIVR + Emma Whale")).toEqual(["MOONRIIVR", "Emma Whale"]);
        expect(splitNames("Tim O'Reilly & Alyson McNamara")).toEqual(["Tim O'Reilly", "Alyson McNamara"]);
        expect(splitNames("A, B + C")).toEqual(["A", "B", "C"]);
    });

    it("makes stable keys", () => {
        expect(slugify("Jon & Roy!")).toBe("jon-roy");
        expect(slugify("Beyoncé")).toBe("beyonce");
    });
});

describe("detectGenres", () => {
    it("matches whole words only", () => {
        expect(detectGenres("A popular night out")).toEqual([]);
        expect(detectGenres("Indie pop and punk")).toEqual(["indie", "pop", "punk"]);
        expect(detectGenres("A New Year's Emo Night")).toEqual(["emo"]);
        expect(detectGenres("Live in Dublin, Alaska")).toEqual([]);
    });

    it("ignores everyday words in strict mode (descriptions)", () => {
        const prose = "Fans across the country, back to his roots, the party in full swing";
        expect(detectGenres(prose)).toEqual(expect.arrayContaining(["country", "jazz", "roots-rock"]));
        expect(detectGenres(prose, { strict: true })).toEqual([]);
        expect(detectGenres("a night of punk rock and the Hamilton Philharmonic", { strict: true })).toEqual(["classical", "punk", "rock"]);
    });
});

describe("headlinerFromTitle", () => {
    it("drops a tour or show name after a colon or spaced dash", () => {
        expect(headlinerFromTitle("Sean Collins: Good to Be Here")).toBe("Sean Collins");
        expect(headlinerFromTitle("DREAMER – The Authentic Supertramp Experience")).toBe("DREAMER");
        expect(headlinerFromTitle("Jon & Roy")).toBe("Jon & Roy");
        expect(headlinerFromTitle("Jessi Cruickshank DJs: Evening Club")).toBe("Jessi Cruickshank");
        expect(headlinerFromTitle("Mission: Impossible - Fallout In Concert")).toBe("Mission: Impossible - Fallout In Concert");
        expect(headlinerFromTitle("Blink-182")).toBe("Blink-182");
    });
});

describe("parseClock", () => {
    it("reads 12-hour times and rejects prose", () => {
        expect(parseClock("6:30 PM")).toEqual({ hour: 18, minute: 30 });
        expect(parseClock("6:30PM")).toEqual({ hour: 18, minute: 30 });
        expect(parseClock("12 PM")).toEqual({ hour: 12, minute: 0 });
        expect(parseClock("12:15 AM")).toEqual({ hour: 0, minute: 15 });
        expect(parseClock("90 minutes before show time")).toBeNull();
    });
});

describe("iTunes matching", () => {
    const results = [
        { artistName: "Seán Collins", primaryGenreName: "Pop" },
        { artistName: "Sean Collins", primaryGenreName: "Comedy" },
        { artistName: "Jon and Roy", primaryGenreName: "Traditional Folk" },
        { artistName: "The Arrogant Worms", primaryGenreName: "Pop" },
    ];

    it("only accepts an exact name match, ignoring case, accents, 'the' and '&'", () => {
        expect(artistNameKey("The Arrogant Worms")).toBe(artistNameKey("Arrogant Worms"));
        expect(pickItunesGenre(results, "Jon & Roy")).toBe("Traditional Folk");
        expect(pickItunesGenre(results, "Arrogant Worms")).toBe("Pop");
        expect(pickItunesGenre(results, "Hotel Mira")).toBeNull();
        // Accents are folded, so "Sean Collins" matches the first, more relevant result.
        expect(pickItunesGenre(results, "Sean Collins")).toBe("Pop");
    });

    it("maps catalogue genres to ours and spots comedians", () => {
        expect(genresFromCatalogue("Alternative Folk")).toEqual(["alternative", "folk"]);
        expect(genresFromCatalogue("Hip-Hop/Rap")).toEqual(["hip-hop"]);
        expect(genresFromCatalogue("R&B/Soul")).toEqual(["r-and-b", "soul"]);
        expect(genresFromCatalogue("Singer/Songwriter")).toEqual(["singer-songwriter"]);
        expect(genresFromCatalogue("Children's Music")).toEqual([]);
        expect(isComedyGenre("Standup Comedy")).toBe(true);
        expect(isComedyGenre("Comedy")).toBe(true);
        expect(isComedyGenre("Pop")).toBe(false);
        expect(genresFromCatalogue("Comedy")).toEqual([]);
    });
});

describe("enrichShows", () => {
    const show = (title: string, artists: string[] = [title]): RawShow => ({
        sourceKey: slugify(title), title, artists, startsAt: new Date("2030-01-01T01:00:00Z"), doorsAt: null, endsAt: null,
        description: null, ticketUrl: null, sourceUrl: null, imageUrl: null, priceMin: null, priceMax: null,
        isFree: false, cancelled: false, genres: [], timeTbd: false,
    });

    it("adds catalogue genres, skips comedians and caches lookups", async () => {
        const catalogue: Record<string, string | null> = { "Hotel Mira": "Alternative", "David Cross": "Comedy", "Nobody Known": null };
        const calls: string[] = [];
        const store = memoryLookupStore();
        const lookup = async (name: string) => (calls.push(name), catalogue[name] ?? null);
        const input = { shows: [show("Hotel Mira"), show("David Cross"), show("Nobody Known")], skipped: [] };

        const out = await enrichShows(input, { store, lookup });
        expect(out.shows.map((s) => [s.title, s.genres])).toEqual([["Hotel Mira", ["alternative"]], ["Nobody Known", []]]);
        expect(out.skipped).toEqual([{ title: "David Cross", reason: "comedian (iTunes: Comedy)", sourceKey: "david-cross" }]);

        await enrichShows(input, { store, lookup });
        expect(calls).toHaveLength(3); // the second run used the cache
    });

    it("doesn't look up tribute acts (their names collide with unrelated artists)", async () => {
        const calls: string[] = [];
        const tribute = { ...show("DREAMER – The Authentic Supertramp Experience", ["DREAMER"]) };
        const eagles = { ...show("Hotel California"), description: "Canada's own HOTEL CALIFORNIA, the original Eagles tribute" };
        const out = await enrichShows({ shows: [tribute, eagles], skipped: [] }, {
            store: memoryLookupStore(),
            lookup: async (name) => (calls.push(name), "Metal"),
        });
        expect(calls).toEqual([]);
        expect(out.shows.every((s) => s.genres.length === 0)).toBe(true);
    });

    it("uses cached results without making requests when there's no lookup (--no-lookup)", async () => {
        const store = memoryLookupStore({ "hotel mira": "Alternative", "david cross": "Comedy" });
        const out = await enrichShows({ shows: [show("Hotel Mira"), show("David Cross"), show("Unknown Band")], skipped: [] }, { store });
        expect(out.shows.map((s) => [s.title, s.genres])).toEqual([["Hotel Mira", ["alternative"]], ["Unknown Band", []]]);
        expect(out.skipped.map((s) => s.title)).toEqual(["David Cross"]);
    });

    it("keeps going when a lookup fails", async () => {
        const out = await enrichShows({ shows: [show("Hotel Mira")], skipped: [] }, {
            store: memoryLookupStore(),
            lookup: async () => {
                throw new Error("HTTP 503");
            },
        });
        expect(out.shows).toHaveLength(1);
    });
});
