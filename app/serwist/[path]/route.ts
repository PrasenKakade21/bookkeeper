import { spawnSync } from "node:child_process";
import { createSerwistRoute } from "@serwist/turbopack";

const revision =
  spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).stdout.trim() ||
  crypto.randomUUID();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } =
  createSerwistRoute({
    additionalPrecacheEntries: [
      { url: "/~offline", revision },
      // Vendored sqlite-wasm engine (public/sqlite/). Bump the revision
      // when upgrading @sqlite.org/sqlite-wasm so offline clients refetch.
      { url: "/sqlite/sqlite3.mjs", revision: "sqlite-wasm-3.53.4-build1" },
      { url: "/sqlite/sqlite3.wasm", revision: "sqlite-wasm-3.53.4-build1" },
      { url: "/sqlite/db-worker.js", revision },
    ],
    swSrc: "app/sw.ts",
    useNativeEsbuild: true,
  });
