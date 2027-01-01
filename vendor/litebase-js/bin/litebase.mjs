#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createLitebaseClient, LitebaseError } from "../src/index.mjs";

const USAGE = `Usage:
  litebase migrate new <name>   [--dir <path>]
  litebase migrate status       [--dir <path>]
  litebase migrate up           [--dir <path>] [--dry-run] [--allow-out-of-order]

Migration files are named <version>_<name>.sql (default directory: ./migrations).
status and up read LITEBASE_URL and LITEBASE_SERVICE_KEY from the environment.

Exit codes: 0 success, 1 failure, 2 wrong usage.`;

const FILE_RE = /^(\d{1,18})_([A-Za-z0-9_-]{1,100})\.sql$/;
const NAME_RE = /^[A-Za-z0-9_-]{1,100}$/;

class UsageError extends Error {}

const secrets = [process.env.LITEBASE_SERVICE_KEY, process.env.LITEBASE_URL]
  .map((value) => (value || "").trim())
  .filter(Boolean);

// Error text can come from the gateway or from fetch; never echo the key or URL.
function redact(text) {
  return secrets.reduce((out, secret) => out.split(secret).join("[redacted]"), String(text));
}
const print = (text) => process.stdout.write(`${redact(text)}\n`);
const printError = (text) => process.stderr.write(`${redact(text)}\n`);

function parseArgs(argv) {
  const flags = { dir: "migrations", dryRun: false, allowOutOfOrder: false, help: false };
  const words = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") flags.help = true;
    else if (arg === "--dry-run") flags.dryRun = true;
    else if (arg === "--allow-out-of-order") flags.allowOutOfOrder = true;
    else if (arg === "--dir" || arg.startsWith("--dir=")) {
      const value = arg === "--dir" ? argv[++i] : arg.slice("--dir=".length);
      if (!value || value.startsWith("--")) throw new UsageError("--dir needs a path");
      flags.dir = value;
    } else if (arg.startsWith("-")) {
      // Only the option name: a value may be a secret passed by mistake.
      throw new UsageError(`Unknown option ${arg.split("=")[0]}`);
    } else words.push(arg);
  }
  return { flags, words };
}

async function readMigrations(dir) {
  let entries;
  try {
    entries = await readdir(dir);
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
    throw new Error(`Migrations directory not found: ${resolve(dir)}`);
  }
  const migrations = [];
  const versions = new Map();
  for (const file of entries) {
    if (!file.toLowerCase().endsWith(".sql")) continue;
    const match = FILE_RE.exec(file);
    if (!match) throw new Error(`Invalid migration file name "${file}" (expected <version>_<name>.sql)`);
    const [, version, name] = match;
    const number = BigInt(version);
    if (versions.has(number)) {
      throw new Error(`Duplicate migration version: "${versions.get(number)}" and "${file}"`);
    }
    versions.set(number, file);
    const sql = (await readFile(join(dir, file), "utf8")).replace(/^\uFEFF/, "");
    migrations.push({ version, name, sql, number });
  }
  return migrations.sort((a, b) => (a.number < b.number ? -1 : 1));
}

function createClientFromEnv() {
  const url = (process.env.LITEBASE_URL || "").trim();
  const apiKey = (process.env.LITEBASE_SERVICE_KEY || "").trim();
  const missing = [!url && "LITEBASE_URL", !apiKey && "LITEBASE_SERVICE_KEY"].filter(Boolean);
  if (missing.length) throw new UsageError(`Missing environment variable: ${missing.join(", ")}`);
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    parsed = null;
  }
  if (!parsed || !/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password) {
    throw new UsageError("LITEBASE_URL must be an http(s) URL without credentials");
  }
  return createLitebaseClient({ url, apiKey });
}

async function createMigration(dir, name) {
  if (!NAME_RE.test(name)) throw new UsageError("Name must be 1-100 characters from A-Z a-z 0-9 _ -");
  await mkdir(dir, { recursive: true });
  const taken = new Set((await readMigrations(dir)).map((m) => m.number));
  let number = BigInt(new Date().toISOString().replace(/\D/g, "").slice(0, 14));
  while (taken.has(number)) number++;
  const path = join(dir, `${number}_${name}.sql`);
  await writeFile(path, `-- ${name}\n`, { flag: "wx" });
  print(`Created ${path}`);
}

async function showStatus(dir) {
  const client = createClientFromEnv();
  const local = await readMigrations(dir);
  const { migrations: applied } = await client.migrations.list();
  const appliedByNumber = new Map(applied.map((m) => [BigInt(m.version), m]));
  const latest = applied.reduce((max, m) => (BigInt(m.version) > max ? BigInt(m.version) : max), -1n);

  const rows = local.map((m) => {
    const done = appliedByNumber.get(m.number);
    appliedByNumber.delete(m.number);
    let state = "pending";
    if (done) {
      const checksum = createHash("sha256").update(m.sql.replace(/\r\n/g, "\n")).digest("hex");
      state = checksum === done.checksum ? "applied" : "changed";
    } else if (m.number < latest) {
      state = "out-of-order";
    }
    return { number: m.number, version: m.version, name: m.name, state };
  });
  for (const [number, m] of appliedByNumber) {
    rows.push({ number, version: m.version, name: m.name, state: "missing-file" });
  }
  rows.sort((a, b) => (a.number < b.number ? -1 : 1));

  if (!rows.length) print("No migrations.");
  for (const row of rows) print(`${row.state.padEnd(12)}  ${row.version}  ${row.name}`);
  if (rows.some((row) => row.state === "changed")) {
    printError("Some applied migrations have been edited since they ran. Restore them and add a new migration instead.");
    process.exitCode = 1;
  }
}

async function migrateUp(dir, { dryRun, allowOutOfOrder }) {
  const client = createClientFromEnv();
  const local = await readMigrations(dir);
  if (!local.length) {
    print("No migration files found.");
    return;
  }
  const result = await client.migrations.apply(
    local.map(({ version, name, sql }) => ({ version, name, sql })),
    { dryRun, allowOutOfOrder }
  );
  if (!result.applied.length) {
    print("Already up to date.");
    return;
  }
  for (const m of result.applied) {
    print(`${dryRun ? "would apply" : "applied"}  ${m.version}  ${m.name}`);
  }
  print(`${result.applied.length} migration(s) ${dryRun ? "pending (dry run, nothing changed)" : "applied"}.`);
}

async function main(argv) {
  const { flags, words } = parseArgs(argv);
  if (flags.help) {
    print(USAGE);
    return;
  }
  const [group, command, ...rest] = words;
  if (group !== "migrate") throw new UsageError(group ? `Unknown command "${group}"` : "No command given");
  if ((flags.dryRun || flags.allowOutOfOrder) && command !== "up") {
    throw new UsageError("--dry-run and --allow-out-of-order only apply to migrate up");
  }
  if (command === "new" && rest.length === 1) return createMigration(flags.dir, rest[0]);
  if (command === "status" && !rest.length) return showStatus(flags.dir);
  if (command === "up" && !rest.length) return migrateUp(flags.dir, flags);
  throw new UsageError("Expected: migrate new <name> | migrate status | migrate up");
}

main(process.argv.slice(2)).catch((err) => {
  if (err instanceof UsageError) {
    printError(`${err.message}\n\n${USAGE}`);
    process.exitCode = 2;
    return;
  }
  process.exitCode = 1;
  printError(`Error: ${err.message}`);
  if (!(err instanceof LitebaseError)) return;
  if (err.status) printError(`HTTP status: ${err.status}`);
  const body = err.body && typeof err.body === "object" ? err.body : {};
  for (const field of ["code", "version", "sqlState", "position"]) {
    if (body[field] !== undefined && body[field] !== "") printError(`${field}: ${body[field]}`);
  }
  if (Array.isArray(body.applied) && body.applied.length) {
    printError("Applied before the failure (these stay applied):");
    for (const m of body.applied) printError(`  ${m.version}  ${m.name}`);
  }
  if (err.code === "TIMEOUT" || err.code === "NETWORK_ERROR") {
    printError("The gateway may still be working. Run `litebase migrate status` before retrying.");
  }
});
