import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Vendored browser worker bundles & local SDKs:
    "vendor/**",
    "public/pdf.worker.min.mjs",
    "public/sqlite/sqlite3.mjs",
    "public/sqlite/sqlite3.wasm",
  ]),
]);

export default eslintConfig;
