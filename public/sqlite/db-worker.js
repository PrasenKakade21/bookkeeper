/**
 * Bookkeeper local database worker.
 *
 * Plain module worker (NOT bundled by Next): it is served from /sqlite/ next
 * to the vendored sqlite-wasm build, so the WASM binary resolves via
 * `new URL("sqlite3.wasm", import.meta.url)` with zero bundler config.
 *
 * Created from the main thread with:
 *   new Worker("/sqlite/db-worker.js", { type: "module" })
 *
 * Protocol (main -> worker):  { id: number, type: "init" | "exec" | "batch" | "close",
 *                               sql?: string, bind?: unknown[] | object,
 *                               statements?: { sql: string, bind?: unknown[] | object }[] }
 * Protocol (worker -> main):  { id: number, ok: true, ... } or
 *                              { id: number, ok: false, error: string }
 *
 * Storage: OPFS via the "opfs-sahpool" VFS (single Tab holds the pool lock;
 * needs no COOP/COEP headers). Quirk: sahpool paths MUST be absolute.
 *
 * Schema is versioned with PRAGMA user_version. MIGRATIONS[i] upgrades the
 * database from version i to version i+1. Add new versions by appending.
 * user_id 'local' = the install-and-go on-device profile (pre-auth).
 */

import sqlite3InitModule from "./sqlite3.mjs";

const DB_PATH = "/bookkeeper.sqlite3";
const VFS_NAME = "opfs-sahpool";

/** v1: full ledger + sync-ready columns (UUID text ids, updatedAt, deletedAt). */
const MIGRATION_V1 = `
CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'local',
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'want-to-read',
  genre TEXT NOT NULL DEFAULT '',
  total_pages INTEGER NOT NULL DEFAULT 0,
  current_page INTEGER NOT NULL DEFAULT 0,
  added_at TEXT NOT NULL DEFAULT '',
  added_order REAL NOT NULL DEFAULT 0,
  finished_month INTEGER,
  cover_url TEXT,
  publish_year INTEGER,
  details TEXT,
  cover TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_books_user_updated ON books(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_books_user_status ON books(user_id, status);
CREATE TABLE IF NOT EXISTS reading_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'local',
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  from_page INTEGER NOT NULL DEFAULT 0,
  to_page INTEGER NOT NULL DEFAULT 0,
  pages INTEGER NOT NULL DEFAULT 0,
  minutes REAL NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_book ON reading_sessions(user_id, book_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user_updated ON reading_sessions(user_id, updated_at);
CREATE TABLE IF NOT EXISTS active_session (
  user_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  started_at INTEGER NOT NULL,
  start_page INTEGER NOT NULL DEFAULT 0
);
`;

/** v2: ownership axis — a book can be Want to Read *and* Owned. */
const MIGRATION_V2 = `
ALTER TABLE books ADD COLUMN ownership TEXT;
UPDATE books SET ownership = 'want-to-buy', status = 'want-to-read' WHERE status = 'want-to-buy';
UPDATE books SET ownership = 'owned', status = 'want-to-read' WHERE status = 'already-bought';
`;

/** v3: loan tracking — who a lent/borrowed book is with, since when, due back. */
const MIGRATION_V3 = `
ALTER TABLE books ADD COLUMN loan_name TEXT;
ALTER TABLE books ADD COLUMN loan_date INTEGER;
ALTER TABLE books ADD COLUMN loan_return_by INTEGER;
`;

/**
 * v4: local cover-image cache. Keyed by remote URL, stores the downloaded
 * bytes as a data URL — refetchable any time from book.cover_url, so this
 * table is deliberately never synced (each device fetches once, then reads
 * locally instead of hitting the covers API on every render).
 */
const MIGRATION_V4 = `
CREATE TABLE IF NOT EXISTS covers (
  key TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
`;

/**
 * v5: ebooks — books imported from a local EPUB/PDF. `kind` separates them
 * from physical books; `local_file_id` points at the imported bytes in OPFS
 * (`local-books/<id>.bin`), which stay on the device and never sync.
 */
const MIGRATION_V5 = `
ALTER TABLE books ADD COLUMN kind TEXT NOT NULL DEFAULT 'physical';
ALTER TABLE books ADD COLUMN local_file_id TEXT;
`;

/**
 * v6: cover bytes move out of SQLite into OPFS files (`covers/<sha256>.bin`,
 * see lib/covers/files.ts). The index keeps only file name, mime, size and
 * an LRU stamp — the old `covers` table stays for lazy migration (read once
 * from `data`, write to OPFS, delete the row).
 */
const MIGRATION_V6 = `
CREATE TABLE IF NOT EXISTS cover_files (
  url_key TEXT PRIMARY KEY,
  opfs_name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT '',
  bytes INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
`;

const MIGRATIONS = [MIGRATION_V1, MIGRATION_V2, MIGRATION_V3, MIGRATION_V4, MIGRATION_V5, MIGRATION_V6];

let db = null;
let readyPromise = null;

async function init() {
  const sqlite3 = await sqlite3InitModule();

  try {
    await sqlite3.installOpfsSAHPoolVfs();
  } catch (e) {
    throw new Error(
      "Could not lock the on-device library — another Bookkeeper tab may still hold it. " +
        "Close other Bookkeeper tabs and reload. Details: " +
        ((e && e.message) || String(e)),
    );
  }

  db = new sqlite3.oo1.DB({ filename: DB_PATH, flags: "c", vfs: VFS_NAME });
  try {
    db.exec("PRAGMA foreign_keys=ON;");
    const current = db.selectValue("PRAGMA user_version") ?? 0;
    for (let i = current; i < MIGRATIONS.length; i++) {
      db.exec("BEGIN;");
      try {
        db.exec(MIGRATIONS[i]);
        db.exec(`PRAGMA user_version=${i + 1};`);
        db.exec("COMMIT;");
      } catch (e) {
        try {
          db.exec("ROLLBACK;");
        } catch {
          /* already rolled back / no transaction */
        }
        throw e;
      }
    }
    return { userVersion: db.selectValue("PRAGMA user_version") ?? MIGRATIONS.length };
  } catch (e) {
    try {
      db.close();
    } catch {
      /* ignore close errors during failed init */
    }
    db = null;
    throw e;
  }
}

function ensureReady() {
  if (!readyPromise) {
    // Reset on init failure so a later call can retry (e.g. stuck lock released).
    readyPromise = init().catch((e) => {
      readyPromise = null;
      throw e;
    });
  }
  return readyPromise;
}

self.onmessage = async (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg.id !== "number") return;
  try {
    if (msg.type === "init") {
      const info = await ensureReady();
      self.postMessage({ id: msg.id, ok: true, userVersion: info.userVersion });
    } else if (msg.type === "exec") {
      await ensureReady();
      const resultRows = [];
      db.exec({
        sql: msg.sql,
        bind: msg.bind ?? [],
        rowMode: "object",
        resultRows,
      });
      self.postMessage({ id: msg.id, ok: true, rows: resultRows });
    } else if (msg.type === "batch") {
      await ensureReady();
      const statements = Array.isArray(msg.statements) ? msg.statements : [];
      db.exec("BEGIN;");
      try {
        for (const stmt of statements) {
          db.exec({ sql: stmt.sql, bind: stmt.bind ?? [] });
        }
        db.exec("COMMIT;");
      } catch (e) {
        try {
          db.exec("ROLLBACK;");
        } catch {
          /* already rolled back / no transaction */
        }
        throw e;
      }
      self.postMessage({ id: msg.id, ok: true });
    } else if (msg.type === "close") {
      readyPromise = null;
      if (db) {
        try {
          db.close();
        } finally {
          db = null;
        }
      }
      self.postMessage({ id: msg.id, ok: true });
    } else {
      throw new Error(`Unknown db-worker message type: ${String(msg.type)}`);
    }
  } catch (e) {
    self.postMessage({ id: msg.id, ok: false, error: (e && e.message) || String(e) });
  }
};
