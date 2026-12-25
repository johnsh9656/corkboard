import { zonedTimeToUtc } from "@corkboard/shared";

const MONTHS: Record<string, number> = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

/** Hour used when a listing gives a date but no time (most local shows start around 8 PM). */
export const DEFAULT_SHOW_HOUR = 20;

export interface ListingTimes {
    startsAt: Date;
    doorsAt: Date | null;
    endsAt: Date | null;
    timeTbd: boolean;
}

interface ClockTime {
    hour: number;
    minute: number;
    label: string;
}

function to24h(hour: number, minute: number, ampm: string): { hour: number; minute: number } {
    let h = hour % 12;
    if (ampm.toUpperCase() === "PM") h += 12;
    return { hour: h, minute };
}

/** Month number (1-12) from a month name or abbreviation ("March", "Sept", "jun"), or null. */
export function monthNumber(name: string): number | null {
    return MONTHS[name.trim().slice(0, 3).toLowerCase()] ?? null;
}

/** The first "7:30 PM" / "7PM" / "6:30pm" clock time in the text, 24-hour; null if none. */
export function parseClock(text: string): { hour: number; minute: number } | null {
    const t = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\b/i);
    if (!t) return null;
    const hour = Number(t[1]);
    if (hour < 1 || hour > 12) return null;
    return to24h(hour, t[2] ? Number(t[2]) : 0, t[3]!);
}

/**
 * Parses venue date lines such as
 *   "FRI JAN 22, 2027 • 7PM DOORS, 8PM SHOW"
 *   "SAT MAR 6, 2027 • 7PM DOORS, 7:30PM SHOW"
 *   "FRI JAN 22, 2027 • 6PM / 8:30PM"           (two sittings: the first is used)
 *   "SAT FEB 20, 2027 • 3PM DOORS, 4PM BELL"
 *   "SAT MAR 20, 2027 • 10:30AM - 4:00PM"      (start and end)
 *   "SAT MAY 29, 2027 • 5PM VIP DOORS, 6PM DOOR, 7PM SHOW"
 *   "THU JUNE 10, 2027"                         (no time: DEFAULT_SHOW_HOUR, timeTbd)
 * Times are America/Toronto wall-clock times; results are UTC instants.
 */
export function parseListingDateLine(line: string): ListingTimes | null {
    const m = line.match(
        /^\s*(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b(.*)$/i,
    );
    if (!m) return null;
    const month = MONTHS[m[1]!.toLowerCase()];
    if (!month) return null;
    const day = Number(m[2]);
    const year = Number(m[3]);
    const rest = m[4] ?? "";

    const times: ClockTime[] = [];
    for (const t of rest.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*([A-Z][A-Z ]*?)?\s*(?=[,/–-]|$)/gi)) {
        const { hour, minute } = to24h(Number(t[1]), t[2] ? Number(t[2]) : 0, t[3]!);
        times.push({ hour, minute, label: (t[4] ?? "").trim().toUpperCase() });
    }
    const at = (c: { hour: number; minute: number }) => zonedTimeToUtc({ year, month, day, ...c });

    if (times.length === 0) {
        return { startsAt: at({ hour: DEFAULT_SHOW_HOUR, minute: 0 }), doorsAt: null, endsAt: null, timeTbd: true };
    }

    const doors = times.filter((t) => /\bDOORS?\b/.test(t.label) && !/\bVIP\b/.test(t.label)).at(-1) ?? null;
    const show = times.find((t) => /\b(SHOW|BELL|START|STARTS)\b/.test(t.label)) ?? null;
    const unlabeled = times.filter((t) => t.label === "");
    const isRange = /\d\s*(?:AM|PM)\s*[–-]\s*\d/i.test(rest);

    const start = show ?? unlabeled[0] ?? doors ?? times[0]!;
    const end = isRange && !show && unlabeled.length >= 2 ? unlabeled[1]! : null;

    return {
        startsAt: at(start),
        doorsAt: doors && doors !== start ? at(doors) : null,
        endsAt: end ? at(end) : null,
        timeTbd: false,
    };
}
