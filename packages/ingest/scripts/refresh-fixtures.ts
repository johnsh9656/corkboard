/**
 * Re-downloads each venue's listing pages into test/fixtures (pnpm ingest:fixtures).
 * Run it when a site changes, then update the expectations in test/*.test.ts.
 * HTML is stripped of scripts, styles and SVGs to keep fixtures small; the capture time
 * is saved so tests can treat "now" as the moment the page was fetched.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as cheerio from "cheerio";
import { loadEnvFile } from "../src/db.js";
import { carbonhouseListUrl } from "../src/lib/carbonhouse.js";
import { fetchJson, fetchText } from "../src/lib/http.js";
import { ticketmasterEventsUrl } from "../src/lib/ticketmaster.js";
import { TD_ROOMS, type TdRoom } from "../src/tdsite.js";

const dir = fileURLToPath(new URL("../test/fixtures/", import.meta.url));
mkdirSync(`${dir}td`, { recursive: true });

function stripHtml(html: string): string {
    const $ = cheerio.load(html);
    $('script:not([type="application/ld+json"]), style, svg, noscript, iframe, link, meta:not([property="og:image"])').remove();
    // Keep only what parsers read.
    const keep = new Set(["class", "href", "src", "data-src", "alt", "type", "id", "title", "data-text", "property", "content"]);
    $("*").each((_, el) => {
        if (el.type !== "tag") return;
        for (const name of Object.keys(el.attribs)) if (!keep.has(name)) $(el).removeAttr(name);
    });
    $("*")
        .contents()
        .filter((_, n) => n.type === "comment")
        .remove();
    return $.html();
}

const TD = "https://www.tdcoliseum.com/";
const pages: { file: string; url: string; kind: "html" | "json" | "fragment" }[] = [
    { file: "mills.html", url: "https://www.millshardware.ca/", kind: "html" },
    { file: "bridgeworks.html", url: "https://bridgeworks.ca/", kind: "html" },
    { file: "corktown.json", url: "https://corktownpub.ca/wp-json/tribe/events/v1/events?per_page=50", kind: "json" },
    { file: "mcintyre.json", url: "https://mcintyrepac.ca/wp-json/tribe/events/v1/events?per_page=50", kind: "json" },
    { file: "mcintyre-event.html", url: "https://mcintyrepac.ca/event/dreamer/", kind: "html" },
    // TD Coliseum: the concert listing fragment and a few event pages covering each layout
    // (support act line, two showings, "X Presents", "A with B", a show in The Studio).
    { file: "td/list.json", url: carbonhouseListUrl(TD, 1), kind: "fragment" },
    ...["nickelback27", "kpdh27", "hpo060327", "hpo160127-1", "meatloaf27"].map((slug) => ({
        file: `td/${slug}.html`,
        url: `${TD}events/detail/${slug}`,
        kind: "html" as const,
    })),
];

// Ticketmaster (only with a key in packages/ingest/.env). The key is never written to a fixture.
loadEnvFile();
const tmKey = process.env.TICKETMASTER_DISCOVERY_KEY?.trim();
const tmPages = tmKey
    ? (Object.keys(TD_ROOMS) as TdRoom[]).map((room) => ({ file: `td/tm-${room}.json`, url: ticketmasterEventsUrl(TD_ROOMS[room].tmVenueId, tmKey), kind: "tm" as const }))
    : [];
if (!tmKey) console.log("No TICKETMASTER_DISCOVERY_KEY: keeping the saved Ticketmaster fixtures.");

/** Drops Ticketmaster's _links (API paths) and anything else not used by the parser. */
function stripTm(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(stripTm);
    if (value && typeof value === "object") {
        return Object.fromEntries(
            Object.entries(value)
                .filter(([k]) => !["_links", "seatmap", "products", "promoter", "promoters", "accessibility", "ticketLimit", "ticketing", "sales", "outlets"].includes(k))
                .map(([k, v]) => [k, stripTm(v)]),
        );
    }
    return value;
}

let failures = 0;
for (const p of [...pages, ...tmPages]) {
    let body: string;
    try {
        if (p.kind === "html") body = stripHtml(await fetchText(p.url));
        else if (p.kind === "json") body = JSON.stringify(await fetchJson(p.url), null, 2);
        else if (p.kind === "tm") body = JSON.stringify(stripTm(await fetchJson(p.url)), null, 2);
        else body = JSON.stringify(stripHtml((await fetchJson(p.url)) as string));
    } catch (err) {
        // TD Coliseum's CDN sometimes refuses for a while: keep the previous fixture.
        failures++;
        console.log(`${p.file}: NOT refreshed (${err instanceof Error ? err.message : String(err)})`);
        continue;
    }
    if (tmKey && body.includes(tmKey)) throw new Error(`${p.file} would contain the API key; not saved`);
    writeFileSync(`${dir}${p.file}`, body);
    console.log(`${p.file}: ${(body.length / 1024).toFixed(0)} KB`);
}
writeFileSync(`${dir}captured-at.json`, JSON.stringify({ capturedAt: new Date().toISOString() }, null, 2) + "\n");
console.log(failures ? `Fixtures saved, ${failures} kept from before (see above).` : "Fixtures saved.");
