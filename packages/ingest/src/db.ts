import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@corkboard/shared/db";

export type Db = SupabaseClient<Database>;

export interface Target {
    kind: "local" | "remote";
    url: string;
    client: Db;
}

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** Loads packages/ingest/.env if present (never committed; see .env.example). */
export function loadEnvFile(): void {
    const path = fileURLToPath(new URL("../.env", import.meta.url));
    if (existsSync(path)) process.loadEnvFile(path);
}

function localCredentials(): { url: string; key: string } {
    let out: string;
    try {
        out = execSync("supabase status -o json", { cwd: REPO_ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
        throw new Error("Local Supabase isn't running. Start Docker Desktop, then `pnpm db:start`.");
    }
    const json = JSON.parse(out.slice(out.indexOf("{"))) as Record<string, string | undefined>;
    const url = json.API_URL;
    const key = json.SERVICE_ROLE_KEY ?? json.SECRET_KEY;
    if (!url || !key) throw new Error("`supabase status` didn't report an API URL and service-role key.");
    return { url, key };
}

/** Local Supabase by default; the hosted project only when asked for explicitly. */
export function connect(remote: boolean): Target {
    let url: string;
    let key: string;
    if (remote) {
        url = process.env.SUPABASE_URL ?? "";
        key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
        if (!url || !key) {
            throw new Error("--remote needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in packages/ingest/.env");
        }
    } else {
        ({ url, key } = localCredentials());
    }
    const client = createClient<Database>(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
    return { kind: remote ? "remote" : "local", url, client };
}
