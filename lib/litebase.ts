import { createLitebaseClient } from "litebase-js";

/**
 * Shared server-side Litebase client.
 *
 * Uses placeholder fallbacks so Next.js static builds (`next build`) never
 * throw at import time when env vars are omitted. Route handlers check
 * `isLitebaseConfigured()` before attempting remote calls.
 */
export const litebase = createLitebaseClient({
  baseUrl: process.env.LITEBASE_URL || "http://localhost:8088",
  apiKey: process.env.LITEBASE_API_KEY || "lb_sk_unconfigured",
});

export function isLitebaseConfigured(): boolean {
  return Boolean(process.env.LITEBASE_URL && process.env.LITEBASE_API_KEY);
}

export const LITEBASE_PROJECT_SLUG = process.env.LITEBASE_PROJECT_SLUG || "";
