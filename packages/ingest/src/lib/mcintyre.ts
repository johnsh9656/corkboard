import * as cheerio from "cheerio";
import { cleanText, parsePrices, type PriceInfo } from "./text.js";

/**
 * McIntyre's Events Calendar API has no prices; its event pages do, as a "Price Range" table
 * (Premium $62.00 / Regular $56.00 / Balcony Rear $49.00) next to the box-office link.
 */
export function parseMcIntyreEventPage(html: string): PriceInfo & { ticketUrl: string | null } {
    const $ = cheerio.load(html);
    const prices = $(".single_event_additional_content .price_cost")
        .toArray()
        .map((el) => cleanText($(el).text()));
    const ticketUrl = $("a.single_event_buyticket_btn").first().attr("href")?.trim() || null;
    return { ...parsePrices(prices), ticketUrl };
}
