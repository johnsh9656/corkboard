import * as cheerio from "cheerio";
import type { ParseResult, RawShow, Skipped } from "../types.js";
import { parseListingDateLine } from "./dates.js";
import { cleanText, headlinerFromTitle, parsePrices, slugify, splitNames, torontoDateKey } from "./text.js";

/** Ticket buttons that mark a text block as a show listing. */
const CTA = /^(GET TICKETS|BUY TICKETS|TICKETS|SOLD OUT|FREE WITH RSVP|RSVP)$/i;
const DATE_LINE = /^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+[a-z]{3}/i;
const WITH_LINE = /^with\s+/i;
const FEATURING_LINE = /^featuring(?:\s+music\s+from)?\s+/i;

export interface SquarespaceOptions {
    /** Page URL, used to resolve relative links. */
    pageUrl: string;
    /** Listings whose text matches are skipped (e.g. comedy nights at a mixed-use venue). */
    exclude?: RegExp;
    /** Shows before this instant are dropped (default: now minus 6 hours). */
    now?: Date;
}

/**
 * Parses a Squarespace events page laid out as one text block per show:
 *
 *   [eyebrow, p.sqsrte-small]   e.g. "FEAR OF CHANGE TOUR"
 *   [title, h1–h4 or p.sqsrte-large]
 *   "with A + B"                support acts
 *   "FRI JAN 22, 2027 • 7PM DOORS, 8PM SHOW"
 *   "General Admission | 19+"
 *   "$35 (+SC/HST) Advance"
 *   [ticket button]
 *
 * with the flyer in the image block just before it. Used by Mills Hardware and Bridgeworks.
 */
export function parseSquarespaceListings(html: string, opts: SquarespaceOptions): ParseResult {
    const $ = cheerio.load(html);
    const cutoff = (opts.now ?? new Date()).getTime() - 6 * 3600_000;
    const shows: RawShow[] = [];
    const skipped: Skipped[] = [];
    const seenKeys = new Set<string>();

    $(".sqs-html-content").each((_, content) => {
        const $content = $(content);
        const cta = $content
            .find("a")
            .filter((_, a) => CTA.test(cleanText($(a).text())))
            .first();
        if (cta.length === 0) return;

        const elements = $content
            .children()
            .toArray()
            .map((el) => ({
                tag: el.tagName.toLowerCase(),
                cls: $(el).attr("class") ?? "",
                text: cleanText($(el).text()),
            }))
            .filter((e) => e.text && !CTA.test(e.text));

        const titleEl = elements.find((e) => /^h[1-4]$/.test(e.tag) || /\bsqsrte-large\b/.test(e.cls));
        const dateIdx = elements.findIndex((e) => DATE_LINE.test(e.text));
        const label = titleEl?.text ?? elements[0]?.text ?? "(untitled)";
        if (!titleEl) {
            skipped.push({ title: label, reason: "no title element" });
            return;
        }
        if (dateIdx < 0) {
            skipped.push({ title: label, reason: "no date line" });
            return;
        }
        const times = parseListingDateLine(elements[dateIdx]!.text);
        if (!times) {
            skipped.push({ title: label, reason: `unreadable date "${elements[dateIdx]!.text}"` });
            return;
        }
        if (times.startsAt.getTime() < cutoff) {
            skipped.push({ title: label, reason: "in the past" });
            return;
        }

        const allText = elements.map((e) => e.text).join("\n");
        if (opts.exclude?.test(allText)) {
            skipped.push({ title: label, reason: "excluded (not a music listing)" });
            return;
        }

        const title = titleEl.text;
        const withNames = elements.filter((e) => WITH_LINE.test(e.text)).flatMap((e) => splitNames(e.text.replace(WITH_LINE, "")));
        const featuring = elements
            .filter((e) => FEATURING_LINE.test(e.text))
            .flatMap((e) => splitNames(e.text.replace(FEATURING_LINE, "")));
        // "Featuring music from X" names the performer when the title is an event name.
        const artists = featuring.length > 0 ? [...featuring, ...withNames] : [headlinerFromTitle(title), ...withNames];

        const priceLines = elements.map((e) => e.text).filter((t) => /\$|\bfree\b/i.test(t));
        const price = parsePrices([...priceLines, cleanText(cta.text())]);

        const descriptionLines = elements
            .filter((e, i) => e !== titleEl && i !== dateIdx && !WITH_LINE.test(e.text) && !FEATURING_LINE.test(e.text))
            .filter((e) => !/\$/.test(e.text))
            .map((e) => e.text);

        const href = cta.attr("href");
        const ticketUrl = href ? new URL(href, opts.pageUrl).toString() : null;

        // Fluid-engine pages nest .sqs-block inside .fe-block: step out to the outermost block,
        // then take the flyer only from the block directly before (never an unrelated image further up).
        const outer = $content.closest(".fe-block");
        const block = outer.length > 0 ? outer : $content.closest(".sqs-block");
        const img = block.prev(".fe-block, .sqs-block").find("img").first();
        const imgSrc = img.attr("data-src") ?? img.attr("src") ?? null;

        let sourceKey = `${torontoDateKey(times.startsAt)}:${slugify(artists[0] ?? title)}`;
        // Two listings on the same day for the same act (e.g. early and late sittings).
        for (let n = 2; seenKeys.has(sourceKey); n++) sourceKey = `${sourceKey.replace(/#\d+$/, "")}#${n}`;
        seenKeys.add(sourceKey);

        shows.push({
            sourceKey,
            title,
            startsAt: times.startsAt,
            doorsAt: times.doorsAt,
            endsAt: times.endsAt,
            timeTbd: times.timeTbd,
            description: descriptionLines.length > 0 ? descriptionLines.join("\n") : null,
            artists,
            ticketUrl,
            sourceUrl: opts.pageUrl,
            imageUrl: imgSrc ? new URL(imgSrc, opts.pageUrl).toString() : null,
            priceMin: price.priceMin,
            priceMax: price.priceMax,
            isFree: price.isFree,
            cancelled: false,
            genres: [],
        });
    });

    return { shows, skipped };
}
