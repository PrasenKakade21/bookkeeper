import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const sdkRoot = resolve(__dirname, "..");

const esmDist = await import(pathToFileURL(resolve(sdkRoot, "dist/index.mjs")).href);
const esmRoot = await import(pathToFileURL(resolve(sdkRoot, "index.mjs")).href);
const require = createRequire(import.meta.url);
const cjsDist = require(resolve(sdkRoot, "dist/index.cjs"));

const esmKeys = Object.keys(esmDist).sort();
const rootKeys = Object.keys(esmRoot).sort();
const cjsKeys = Object.keys(cjsDist).sort();

if (JSON.stringify(esmKeys) !== JSON.stringify(rootKeys)) {
  throw new Error(`Root index.mjs exports (${rootKeys}) do not match dist/index.mjs (${esmKeys})`);
}
if (JSON.stringify(esmKeys) !== JSON.stringify(cjsKeys)) {
  throw new Error(`CJS dist/index.cjs exports (${cjsKeys}) do not match ESM dist/index.mjs (${esmKeys})`);
}

const dts = readFileSync(resolve(sdkRoot, "index.d.ts"), "utf8");
for (const copy of ["dist/index.d.ts", "dist/index.d.cts"]) {
  if (readFileSync(resolve(sdkRoot, copy), "utf8") !== dts) {
    throw new Error(`${copy} is out of date with index.d.ts — run "npm run build"`);
  }
}
for (const key of esmKeys) {
  const re = new RegExp(`export\\s+(?:declare\\s+)?(?:class|function|const)\\s+${key}\\b`);
  if (!re.test(dts)) {
    throw new Error(`Missing TypeScript declaration in index.d.ts for export "${key}"`);
  }
}

console.log(`Typecheck & export parity OK (${esmKeys.length} exports: ${esmKeys.join(", ")})`);
