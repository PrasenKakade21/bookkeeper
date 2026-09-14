/**
 * Copy the pdf.js worker into public/ so the PDF reader can load it from a
 * same-origin URL ("/pdf.worker.min.mjs"). Runs via the `predev` and
 * `prebuild` npm hooks. Kept in sync with the installed pdfjs-dist version
 * on every run, so upgrades can never desync the worker.
 */
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs");
const dest = join(root, "public", "pdf.worker.min.mjs");

if (!existsSync(src)) {
  console.error(`[copy-pdf-worker] worker not found at ${src} — is pdfjs-dist installed?`);
  process.exit(1);
}
mkdirSync(dirname(dest), { recursive: true });
copyFileSync(src, dest);
console.log("[copy-pdf-worker] public/pdf.worker.min.mjs updated");
