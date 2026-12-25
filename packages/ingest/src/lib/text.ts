import * as cheerio from "cheerio";

/** Collapses whitespace (including non-breaking and zero-width characters) and trims. */
export function cleanText(s: string): string {
    return s
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        .replace(/[\s\u00A0]+/g, " ")
        .trim();
}

/** Decodes HTML entities and strips tags, e.g. from WordPress titles and descriptions. */
export function htmlToText(html: string): string {
    if (!html) return "";
    const $ = cheerio.load(`<div id="x">${html.replace(/<\/(p|div|li|h\d)>|<br\s*\/?>/gi, "$&\n")}</div>`);
    return $("#x")
        .text()
        .split("\n")
        .map(cleanText)
        .filter(Boolean)
        .join("\n");
}

export interface PriceInfo {
    priceMin: number | null;
    priceMax: number | null;
    isFree: boolean;
}

/** Reads "$35", "$69.50-$73.40", "$20 – $150", "Free" or "FREE WITH RSVP" from text lines. */
export function parsePrices(lines: string[]): PriceInfo {
    const prices: number[] = [];
    let free = false;
    for (const line of lines) {
        if (/\bfree\b/i.test(line) && !/\$/.test(line)) free = true;
        for (const m of line.matchAll(/\$\s*(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)/g)) {
            const n = Number(m[1]?.replace(/,/g, ""));
            if (Number.isFinite(n)) prices.push(n);
        }
    }
    if (prices.length === 0) {
        return { priceMin: null, priceMax: null, isFree: free };
    }
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return { priceMin: min, priceMax: max, isFree: max === 0 };
}

/** Lowercase, ASCII-ish slug for source keys: "Jon & Roy!" -> "jon-roy". */
export function slugify(s: string): string {
    return s
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

/** Splits a support line ("MOONRIIVR + Emma Whale", "A & B, C") into names. */
export function splitNames(s: string): string[] {
    return s
        .split(/\s*(?:\+|,|\s&\s)\s*/)
        .map(cleanText)
        .filter(Boolean);
}

/**
 * The performer in a show title that adds a tour or show name after a colon or a spaced dash:
 * "Sean Collins: Good to Be Here" -> "Sean Collins", "DREAMER – The Supertramp Experience" -> "DREAMER".
 */
export function headlinerFromTitle(title: string): string {
    // Film-score concerts ("Mission: Impossible - Fallout In Concert") have no performer in the title.
    if (/\bin concert\b/i.test(title)) return cleanText(title);
    const head = cleanText(title.split(/:\s|\s[–—-]\s/)[0] ?? "")
        // "Jessi Cruickshank DJs: Evening Club": the performer is the person, not "... DJs".
        .replace(/\s+(?:DJs|DJ set|live)$/i, "");
    return head || cleanText(title);
}

/** "2027-01-15" for a UTC instant, in Toronto local time. */
export function torontoDateKey(d: Date): string {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Toronto",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(d);
}
