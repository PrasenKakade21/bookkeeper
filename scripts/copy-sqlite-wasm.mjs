/**
 * Copy the sqlite-wasm build into public/sqlite/ so the DB worker can load
 * it from a same-origin URL ("/sqlite/sqlite3.mjs" + "sqlite3.wasm").
 * Runs via the `predev` and `prebuild` npm hooks. Kept in sync with the
 * installed @sqlite.org/sqlite-wasm version on every run, so upgrades can
 * never desync the on-device engine. `db-worker.js` is ours (not copied).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "node_modules", "@sqlite.org", "sqlite-wasm", "dist");
const files = [
  ["index.mjs", "sqlite3.mjs"],
  ["sqlite3.wasm", "sqlite3.wasm"],
];

const pkgPath = join(root, "node_modules", "@sqlite.org", "sqlite-wasm", "package.json");
if (!existsSync(pkgPath)) {
  console.error(`[copy-sqlite-wasm] package not found at ${pkgPath} — is @sqlite.org/sqlite-wasm installed?`);
  process.exit(1);
}

for (const [srcName] of files) {
  const src = join(dist, srcName);
  if (!existsSync(src)) {
    console.error(`[copy-sqlite-wasm] ${srcName} not found at ${src} — is @sqlite.org/sqlite-wasm installed?`);
    process.exit(1);
  }
}

const destDir = join(root, "public", "sqlite");
mkdirSync(destDir, { recursive: true });
for (const [srcName, destName] of files) {
  copyFileSync(join(dist, srcName), join(destDir, destName));
}
const installed = JSON.parse(readFileSync(pkgPath, "utf-8")).version;
let spec = null;
try {
  spec = JSON.parse(readFileSync(join(root, "package.json"), "utf-8")).dependencies?.[
    "@sqlite.org/sqlite-wasm"
  ] ?? null;
} catch {
  // package.json is always present next to this script; stay quiet if not.
}
const pinned = typeof spec === "string" ? spec.replace(/^[~^>=<v]+/, "") : null;
if (pinned && installed !== pinned) {
  console.warn(
    `[copy-sqlite-wasm] installed ${installed} differs from package.json (${spec}) — vendored the installed build; check the upgrade is intentional.`,
  );
}
console.log(`[copy-sqlite-wasm] public/sqlite/sqlite3.{mjs,wasm} updated (@sqlite.org/sqlite-wasm@${installed})`);
