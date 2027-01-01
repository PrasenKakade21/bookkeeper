import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const sdkRoot = resolve(__dirname, "..");
const srcDir = resolve(sdkRoot, "src");
const distDir = resolve(sdkRoot, "dist");

const MODULE_ORDER = [
  "errors.mjs",
  "utils.mjs",
  "http.mjs",
  "modules/sql.mjs",
  "modules/nosql.mjs",
  "modules/redis.mjs",
  "modules/auth.mjs",
  "modules/storage.mjs",
  "modules/realtime.mjs",
  "modules/migrations.mjs",
  "webhooks.mjs",
  "client.mjs",
  "admin.mjs",
];

const PUBLIC_EXPORTS = [
  "LitebaseError",
  "statusToErrorCode",
  "LitebaseClient",
  "createLitebaseClient",
  "createClient",
  "LitebaseAdmin",
  "createLitebaseAdmin",
  "verifyWebhookSignature",
];

function stripImportsAndExports(source) {
  return source
    // Remove single-line and multi-line import statements
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*\r?\n?/gm, "")
    // Remove leading `export ` keyword on declarations
    .replace(/^export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, "")
    .trim();
}

function build() {
  mkdirSync(distDir, { recursive: true });

  const chunks = MODULE_ORDER.map((relPath) => {
    const absPath = resolve(srcDir, relPath);
    const raw = readFileSync(absPath, "utf8");
    return `// --- ${relPath} ---\n${stripImportsAndExports(raw)}`;
  });

  const banner = [
    "// litebase-js — Zero-dependency HTTP client SDK for Litebase",
    "// Built from sdk/src/* — works in Node 18+, Bun, Deno, Cloudflare Workers, Vercel Edge, and Browsers.",
    "",
  ].join("\n");

  const body = chunks.join("\n\n");

  const esmOutput = `${banner}${body}\n\nexport {\n  ${PUBLIC_EXPORTS.join(",\n  ")},\n};\n`;

  const cjsOutput = `"use strict";\n\n${banner}${body}\n\nmodule.exports = {\n  ${PUBLIC_EXPORTS.join(",\n  ")},\n};\n`;

  writeFileSync(resolve(distDir, "index.mjs"), esmOutput, "utf8");
  writeFileSync(resolve(distDir, "index.cjs"), cjsOutput, "utf8");

  const dtsPath = resolve(sdkRoot, "index.d.ts");
  copyFileSync(dtsPath, resolve(distDir, "index.d.ts"));
  copyFileSync(dtsPath, resolve(distDir, "index.d.cts"));

  console.log("Built dist/index.mjs, dist/index.cjs, dist/index.d.ts, dist/index.d.cts");
}

build();
