import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createSerwistRoute } from "@serwist/turbopack";

const revision =
  spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).stdout.trim() ||
  crypto.randomUUID();

/**
 * The vendored engine revision tracks the installed
 * @sqlite.org/sqlite-wasm version (kept in sync by
 * scripts/copy-sqlite-wasm.mjs), so upgrades refetch offline clients
 * without a manual bump here. Falls back to the git revision.
 */
function sqliteWasmRevision(): string {
  try {
    const pkg = JSON.parse(
      readFileSync(
        join(process.cwd(), "node_modules", "@sqlite.org", "sqlite-wasm", "package.json"),
        "utf-8",
      ),
    ) as { version?: unknown };
    if (typeof pkg.version === "string" && pkg.version.length > 0) {
      return `sqlite-wasm-${pkg.version}`;
    }
  } catch {
    // Uninstalled/pruned node_modules — the git revision still changes
    // whenever the committed vendored files change.
  }
  return revision;
}

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } =
  createSerwistRoute({
    additionalPrecacheEntries: [
      { url: "/~offline", revision },
      // Vendored sqlite-wasm engine (public/sqlite/).
      { url: "/sqlite/sqlite3.mjs", revision: sqliteWasmRevision() },
      { url: "/sqlite/sqlite3.wasm", revision: sqliteWasmRevision() },
      { url: "/sqlite/db-worker.js", revision },
    ],
    swSrc: "app/sw.ts",
    useNativeEsbuild: true,
  });
