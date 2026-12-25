/**
 * pnpm ingest --all                 scrape every venue into local Supabase
 * pnpm ingest --venue mills         one venue (comma-separate for several)
 * pnpm ingest --all --dry-run       scrape and print, write nothing
 * pnpm ingest --all --remote        write to the hosted project (packages/ingest/.env)
 * pnpm ingest --list                show venue keys
 *   --no-lookup                     no new iTunes requests: use cached artist lookups only
 *   -v, --verbose                   list skipped titles
 */
import { parseArgs } from "node:util";
import { connect, loadEnvFile, type Target } from "./db.js";
import { dbLookupStore, enrichShows, itunesLookup, memoryLookupStore, type LookupStore } from "./enrich.js";
import { fetchJson, fetchText, redact } from "./lib/http.js";
import { toPayload } from "./normalize.js";
import type { ParseResult } from "./types.js";
import { SCRAPERS } from "./venues.js";
import { cancelMissing, emptyCounts, ensureGenres, ensureVenue, finishRun, startRun, writeShows, type WriteCounts } from "./writer.js";

const { values } = parseArgs({
    options: {
        venue: { type: "string" },
        all: { type: "boolean", default: false },
        "dry-run": { type: "boolean", default: false },
        remote: { type: "boolean", default: false },
        list: { type: "boolean", default: false },
        "no-lookup": { type: "boolean", default: false },
        verbose: { type: "boolean", short: "v", default: false },
    },
});

const log = (msg: string) => console.log(msg);
const fmtTime = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Toronto",
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
    }).format(d);
const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
const errorText = (err: unknown) => redact(err instanceof Error ? err.message : String(err));

async function main(): Promise<number> {
    if (values.list) {
        for (const s of SCRAPERS) log(`${s.key.padEnd(12)} ${s.venue.name}`);
        return 0;
    }
    const wanted = values.all ? SCRAPERS.map((s) => s.key) : (values.venue ?? "").split(",").map((v) => v.trim()).filter(Boolean);
    if (wanted.length === 0) {
        log("Usage: pnpm ingest --all | --venue <key>[,<key>] [--dry-run] [--remote] [--no-lookup] [-v]   (--list for keys)");
        return 2;
    }
    const unknown = wanted.filter((k) => !SCRAPERS.some((s) => s.key === k));
    if (unknown.length > 0) {
        log(`Unknown venue key(s): ${unknown.join(", ")}. Try --list.`);
        return 2;
    }

    loadEnvFile();
    const dryRun = values["dry-run"];
    let target: Target | null = null;
    let store: LookupStore = memoryLookupStore();
    if (!dryRun) {
        target = connect(values.remote);
        log(`Writing to ${target.kind} Supabase (${target.url})`);
        await ensureGenres(target.client);
        store = dbLookupStore(target.client);
    } else {
        log("Dry run: nothing will be written.");
        // Reuse cached artist lookups if the database is reachable; never write to it.
        try {
            store = dbLookupStore(connect(values.remote).client, { readOnly: true });
        } catch {
            log("(database not reachable: artist lookups won't be cached)");
        }
    }
    const lookup = itunesLookup(fetchJson);

    let problems = 0;
    for (const scraper of SCRAPERS.filter((s) => wanted.includes(s.key))) {
        log(`\n== ${scraper.venue.name} (${scraper.key})`);
        let result: ParseResult = { shows: [], skipped: [] };
        let error: string | null = null;
        const runId = target ? (await ensureVenue(target.client, scraper.venue), await startRun(target.client, scraper.venue, scraper.key)) : null;
        let counts: WriteCounts = emptyCounts();

        try {
            result = await scraper.scrape({ fetchText, fetchJson, env: process.env });
            if (result.note) log(`  (${result.note})`);
            result = await enrichShows(result, { store, log, ...(values["no-lookup"] ? {} : { lookup }) });
        } catch (err) {
            error = errorText(err);
        }

        for (const show of result.shows) {
            const p = toPayload(show);
            const price = p.is_free ? "free" : p.price_min !== null ? `${money(p.price_min)}${p.price_max !== null && p.price_max !== p.price_min ? `–${money(p.price_max)}` : ""}` : "";
            log(
                `  ${fmtTime(show.startsAt)}${show.timeTbd ? " (time TBD)" : ""}  ${show.title}` +
                    (p.artists.length > 1 || p.artists[0] !== show.title ? `  [${p.artists.join(", ")}]` : "") +
                    (price ? `  ${price}` : "") +
                    (p.genres.length ? `  {${p.genres.join(", ")}}` : "") +
                    (show.cancelled ? "  CANCELLED" : ""),
            );
        }
        if (result.skipped.length > 0) {
            const byReason = new Map<string, string[]>();
            for (const s of result.skipped) byReason.set(s.reason, [...(byReason.get(s.reason) ?? []), s.title]);
            for (const [reason, titles] of byReason) {
                log(`  skipped ${titles.length} (${reason})${values.verbose ? `: ${titles.join("; ")}` : ""}`);
            }
        }

        let vanished = 0;
        if (target && !error) {
            counts = await writeShows(target.client, scraper.venue, result.shows, log);
            if (result.partial) {
                log("  partial scrape: not checking for shows removed from the site this time");
            } else if (result.shows.length > 0) {
                // Still listed by the venue: everything parsed, plus listings filtered out after parsing.
                const seen = [...result.shows.map((s) => s.sourceKey), ...result.skipped.flatMap((s) => (s.sourceKey ? [s.sourceKey] : []))];
                try {
                    vanished = await cancelMissing(target.client, scraper.venue, seen);
                    counts.cancelled += vanished;
                } catch (err) {
                    error = errorText(err);
                }
            }
        }
        if (target) await finishRun(target.client, runId, { found: result.shows.length, counts, error });

        if (error) {
            problems++;
            log(`  ERROR: ${error}`);
        } else if (result.shows.length === 0) {
            problems++;
            log("  WARNING: found no shows (site changed, or nothing listed?)");
        }
        log(
            `  found ${result.shows.length}` +
                (target
                    ? `: ${counts.inserted} new, ${counts.updated} updated, ${counts.unchanged} unchanged` +
                      (vanished ? `, ${vanished} gone from the site (cancelled)` : "") +
                      (counts.failed ? `, ${counts.failed} failed` : "")
                    : ""),
        );
        if (counts.failed > 0) problems++;
    }
    return problems > 0 ? 1 : 0;
}

main().then(
    (code) => process.exit(code),
    (err: unknown) => {
        console.error(err instanceof Error ? err.message : err);
        process.exit(1);
    },
);
