// Zero-dependency Litebase JS/TS Client SDK
// Entry point preserving compatibility with `import { createClient } from "./sdk/index.mjs"`.
// Re-exports the sources directly so it works from a fresh checkout, without
// first building the git-ignored dist/ bundles.
export * from "./src/index.mjs";
