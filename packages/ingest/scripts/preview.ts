/**
 * pnpm ingest:preview [--remote] [--all]
 *
 * Writes packages/ingest/preview.html: a page of the upcoming shows in the database with their
 * flyers, lineup, genres and prices, to eyeball what the scrapers stored until the app exists.
 * Reads the local database by default (--remote: the hosted project, read-only). --all also
 * includes cancelled and hidden shows. The file is gitignored.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { connect, loadEnvFile } from "../src/db.js";

const { values } = parseArgs({ options: { remote: { type: "boolean", default: false }, all: { type: "boolean", default: false } } });

loadEnvFile();
const { client, kind } = connect(values.remote);

let query = client
    .from("events")
    .select(
        "id, title, starts_at, doors_at, status, source, flyer_source_url, price_min, price_max, is_free, ticket_url, source_url, " +
            "venues(name), event_artists(billing_order, artists(name)), event_genres(genres(name))",
    )
    .gte("starts_at", new Date(Date.now() - 6 * 3600_000).toISOString())
    .order("starts_at");
if (!values.all) query = query.eq("status", "published");
const { data, error } = await query;
if (error) throw new Error(error.message);

interface Row {
    id: string;
    title: string;
    starts_at: string;
    doors_at: string | null;
    status: string;
    source: string;
    flyer_source_url: string | null;
    price_min: number | null;
    price_max: number | null;
    is_free: boolean;
    ticket_url: string | null;
    source_url: string | null;
    venues: { name: string } | null;
    event_artists: { billing_order: number; artists: { name: string } | null }[];
    event_genres: { genres: { name: string } | null }[];
}
const rows = (data ?? []) as unknown as Row[];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const when = (iso: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

const cards = rows.map((r) => {
    const lineup = [...r.event_artists].sort((a, b) => a.billing_order - b.billing_order).flatMap((a) => (a.artists ? [a.artists.name] : []));
    const genres = r.event_genres.flatMap((g) => (g.genres ? [g.genres.name] : []));
    const price = r.is_free ? "Free" : r.price_min !== null ? money(r.price_min) + (r.price_max !== null && r.price_max !== r.price_min ? `–${money(r.price_max)}` : "") : "";
    const img = r.flyer_source_url
        ? `<img src="${esc(r.flyer_source_url)}" loading="lazy" referrerpolicy="no-referrer" alt="" onload="this.nextElementSibling.textContent=this.naturalWidth+'×'+this.naturalHeight" onerror="this.parentElement.classList.add('broken');this.nextElementSibling.textContent='image failed to load'"><span class="size"></span>`
        : `<span class="size">no flyer</span>`;
    return `<article class="${r.status}">
  <div class="flyer">${img}</div>
  <div class="body">
    <div class="when">${esc(when(r.starts_at))}${r.status !== "published" ? ` <b>${esc(r.status.toUpperCase())}</b>` : ""}</div>
    <h2>${esc(r.title)}</h2>
    <div class="venue">${esc(r.venues?.name ?? "?")}</div>
    ${lineup.length ? `<div class="lineup">${lineup.map(esc).join(" · ")}</div>` : ""}
    <div class="meta">${genres.map((g) => `<span class="tag">${esc(g)}</span>`).join("")}${price ? `<span class="price">${esc(price)}</span>` : ""}</div>
    <div class="links">${r.ticket_url ? `<a href="${esc(r.ticket_url)}" target="_blank" rel="noreferrer">tickets</a>` : ""}${r.source_url ? `<a href="${esc(r.source_url)}" target="_blank" rel="noreferrer">listing</a>` : ""}${r.flyer_source_url ? `<a href="${esc(r.flyer_source_url)}" target="_blank" rel="noreferrer">image</a>` : ""}<span class="src">${esc(r.source)}</span></div>
  </div>
</article>`;
});

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Corkboard ingest preview (${kind})</title>
<style>
  body { margin: 0; padding: 24px; background: #111; color: #eee; font: 14px/1.4 system-ui, sans-serif; }
  header { margin-bottom: 20px; color: #aaa; }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; }
  article { background: #1c1c1c; border-radius: 10px; overflow: hidden; display: flex; flex-direction: column; }
  article.cancelled, article.hidden { opacity: .55; }
  .flyer { position: relative; aspect-ratio: 1; background: #2a2a2a; display: grid; place-items: center; }
  .flyer img { width: 100%; height: 100%; object-fit: cover; }
  .flyer.broken { outline: 2px solid #e5484d; }
  .size { position: absolute; right: 6px; bottom: 6px; background: #000a; padding: 1px 6px; border-radius: 4px; font-size: 11px; }
  .body { padding: 10px 12px 12px; display: grid; gap: 4px; }
  h2 { margin: 0; font-size: 15px; }
  .when, .venue, .src { color: #aaa; font-size: 12px; }
  .when b { color: #e5484d; }
  .lineup { font-size: 12px; }
  .meta { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
  .tag { background: #333; border-radius: 999px; padding: 0 8px; font-size: 11px; }
  .price { margin-left: auto; font-weight: 600; }
  .links { display: flex; gap: 10px; font-size: 12px; }
  .links a { color: #7cb7ff; }
  .src { margin-left: auto; }
</style></head>
<body>
<header>${rows.length} upcoming ${values.all ? "shows (all statuses)" : "published shows"} from the ${kind} database, generated ${esc(new Date().toLocaleString("en-CA", { timeZone: "America/Toronto" }))}.</header>
<main>
${cards.join("\n")}
</main>
</body></html>
`;

const out = fileURLToPath(new URL("../preview.html", import.meta.url));
writeFileSync(out, html);
console.log(`${rows.length} shows -> ${out}`);
