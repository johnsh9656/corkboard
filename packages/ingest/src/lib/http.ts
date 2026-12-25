/** Polite, identifiable client: one request at a time per site, spaced out, with retries. */
const USER_AGENT = "Mozilla/5.0 (compatible; CorkboardIngest/0.1; live music listings for Hamilton, ON)";

/** Minimum gap between two requests to the same host. */
const DEFAULT_SPACING_MS = 750;
const HOST_SPACING_MS: Record<string, number> = {
    // Its CDN starts answering 406 for a while when requests come in too quickly.
    "www.tdcoliseum.com": 2000,
};
const lastRequestAt = new Map<string, number>();

async function throttle(url: string): Promise<void> {
    const host = new URL(url).host;
    const wait = (lastRequestAt.get(host) ?? 0) + (HOST_SPACING_MS[host] ?? DEFAULT_SPACING_MS) - Date.now();
    lastRequestAt.set(host, Date.now() + Math.max(0, wait));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

const RETRYABLE = (status: number) => status === 406 || status === 429 || status >= 500;

/** Wait before retry `attempt` (1-based): rate-limit answers (406/429) get a longer cool-down. */
function backoffMs(attempt: number, status: number | null): number {
    const base = status === 406 || status === 429 ? 15_000 : 2000;
    return base * 2 ** (attempt - 1);
}

async function get(url: string, accept: string, attempts = 4): Promise<Response> {
    let lastError: Error = new Error(`GET ${redact(url)} failed`);
    for (let i = 1; i <= attempts; i++) {
        await throttle(url);
        let status: number | null = null;
        try {
            const res = await fetch(url, {
                headers: { "User-Agent": USER_AGENT, Accept: accept, "Accept-Language": "en-CA,en;q=0.9" },
                signal: AbortSignal.timeout(20_000),
            });
            if (res.ok) return res;
            status = res.status;
            lastError = new Error(`GET ${redact(url)} -> HTTP ${res.status}`);
            if (!RETRYABLE(res.status)) throw lastError;
        } catch (err) {
            if (err === lastError) throw err; // a non-retryable HTTP status
            lastError = err instanceof Error ? err : new Error(String(err)); // network error or timeout: retry
        }
        // 2s, 4s, 8s; after a 406/429: 15s, 30s, 60s.
        if (i < attempts) await new Promise((r) => setTimeout(r, backoffMs(i, status)));
    }
    throw lastError;
}

/** Hides API keys in URLs that end up in logs or errors. */
export function redact(url: string): string {
    return url.replace(/([?&](?:apikey|api_key|key|token)=)[^&]+/gi, "$1***");
}

export async function fetchText(url: string): Promise<string> {
    return (await get(url, "text/html,application/xhtml+xml")).text();
}

export async function fetchJson(url: string): Promise<unknown> {
    return (await get(url, "application/json")).json();
}
