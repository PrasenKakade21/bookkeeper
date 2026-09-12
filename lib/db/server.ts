/**
 * Server-side database: Turso (libsql) via Drizzle.
 *
 * The client is created lazily at module level but never connects until the
 * first query, so `next build` succeeds without TURSO_* env vars set. Every
 * query path (auth, push/pull) runs only at request time on the server.
 */

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

const url = process.env.TURSO_DATABASE_URL ?? "https://localhost:1";
const authToken = process.env.TURSO_AUTH_TOKEN;

export const serverClient = createClient({ url, authToken });

export const db = drizzle(serverClient);
