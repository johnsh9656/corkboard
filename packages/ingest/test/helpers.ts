import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("./fixtures/", import.meta.url));

export function fixture(name: string): string {
    return readFileSync(`${dir}${name}`, "utf8");
}

export function fixtureJson<T>(name: string): T {
    return JSON.parse(fixture(name)) as T;
}

/** When the fixtures were captured: parsers treat this as "now" so past/future is stable. */
export const CAPTURED_AT = new Date(fixtureJson<{ capturedAt: string }>("captured-at.json").capturedAt);

/** Formats a UTC instant as Toronto wall-clock "YYYY-MM-DD HH:mm" for readable assertions. */
export function toronto(d: Date | null): string | null {
    if (!d) return null;
    const p = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Toronto",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(d);
    const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
    return `${g("year")}-${g("month")}-${g("day")} ${g("hour")}:${g("minute")}`;
}
