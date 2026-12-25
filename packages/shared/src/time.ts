/** Corkboard's display and listing time zone. Times are stored in UTC. */
export const APP_TIME_ZONE = "America/Toronto";

export interface WallClock {
    year: number;
    /** 1–12 */
    month: number;
    day: number;
    hour: number;
    minute: number;
}

/** Minutes to add to UTC to get local time in `timeZone` at `instant` (Toronto: -300 or -240). */
export function timeZoneOffsetMinutes(instant: Date, timeZone: string = APP_TIME_ZONE): number {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    }).formatToParts(instant);
    const get = (type: Intl.DateTimeFormatPartTypes): number =>
        Number(parts.find((p) => p.type === type)?.value ?? Number.NaN);
    const localAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    return Math.round((localAsUtc - instant.getTime()) / 60_000);
}

/**
 * Converts a wall-clock time in `timeZone` (default America/Toronto) to the UTC instant,
 * independent of the machine's own time zone. Handles daylight saving time.
 */
export function zonedTimeToUtc(wall: WallClock, timeZone: string = APP_TIME_ZONE): Date {
    const naive = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute);
    let ts = naive;
    // Two passes settle the offset when the first guess lands on the other side of a DST change.
    for (let i = 0; i < 2; i++) {
        ts = naive - timeZoneOffsetMinutes(new Date(ts), timeZone) * 60_000;
    }
    return new Date(ts);
}
