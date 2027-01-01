# Local storage — SQLite on the user's device

Bookkeeper is offline-first. The library you see is read from a real
SQLite database that lives **in the browser** on the user's device.
A cloud copy (Turso) exists only for cross-device sync.

## Pieces

| Piece | File | Role |
|---|---|---|
| WASM engine (vendored) | `public/sqlite/sqlite3.mjs`, `public/sqlite/sqlite3.wasm` | SQLite build that runs in the browser. Copy of `node_modules/@sqlite.org/sqlite-wasm/dist/index.mjs` + `sqlite3.wasm`, renamed so the worker can resolve the `.wasm` next to it with zero bundler config. Checked into git; `scripts/copy-sqlite-wasm.mjs` (via `predev`/`prebuild`) re-syncs them from the installed package on every run. |
| DB worker | `public/sqlite/db-worker.js` | Plain module worker, **not bundled by Next**. Owns the only DB connection, the schema, and all migrations. |
| Main-thread transport | `lib/db/client.ts` | Thin `postMessage` wrapper (`dbInit` / `dbQuery` / `dbExec` / `dbClose`). Throws during SSR. |
| Typed queries | `lib/db/repository.ts` | Maps rows ↔ `Book` / `ReadingSession` types. All browser-only. |
| Boot / UI state | `store/books.tsx` (`BooksProvider`) | Calls `dbInit()` on mount, loads rows into React state, handles first-run import and failure fallback. |
| Offline precache | `app/serwist/[path]/route.ts`, `app/sw.ts` | Serwist precaches `/sqlite/sqlite3.mjs`, `/sqlite/sqlite3.wasm`, `/sqlite/db-worker.js` so the DB engine works offline. |
| Server mirror (not local) | `lib/db/server.ts`, `lib/db/ledger-schema.ts` | Turso (libsql) via Drizzle. Schema mirrors on-device v1; namespaced per user by Better-Auth `user.id`. |

## How it loads on the device

1. **Static files served.** `/sqlite/db-worker.js`, `/sqlite/sqlite3.mjs`,
   `/sqlite/sqlite3.wasm` are served as static assets from `public/sqlite/`.
   On repeat visits they come from the Serwist precache (revisions pinned in
   `app/serwist/[path]/route.ts` — bump the `sqlite-wasm-*` revision when
   upgrading the npm package).
2. **Worker spawned (client only).** `ensureWorker()` in `lib/db/client.ts`
   runs `new Worker("/sqlite/db-worker.js", { type: "module" })`. One `Worker`
   per tab; calls are multiplexed by incrementing `id` with a
   `pending: Map<id, {resolve, reject}>`.
3. **`init` message.** `BooksProvider`'s mount effect (`store/books.tsx`)
   sends `{ type: "init" }`. The worker (`public/sqlite/db-worker.js`):
   - `await sqlite3InitModule()` — this fetches `sqlite3.wasm` via
     `new URL("sqlite3.wasm", import.meta.url)`,
   - `await sqlite3.installOpfsSAHPoolVfs()` — installs the
     `opfs-sahpool` virtual filesystem. Chosen because it needs **no
     COOP/COEP headers**. Quirk: sahpool paths must be absolute, hence
     `DB_PATH = "/bookkeeper.sqlite3"`. One tab holds the pool lock.
   - opens `new sqlite3.oo1.DB({ filename: DB_PATH, flags: "c", vfs: "opfs-sahpool" })`,
   - `PRAGMA foreign_keys=ON`, then runs pending `MIGRATIONS` based on
     `PRAGMA user_version` (each in `BEGIN … COMMIT`, version bumped per step).
4. **`exec` messages.** Every repository call posts
   `{ type: "exec", sql, bind }`; the worker runs `db.exec({ sql, bind,
   rowMode: "object", resultRows })` and posts `{ ok: true, rows }` back.
   `dbQuery` returns rows, `dbExec` awaits apply.
5. **State hydration.** After `dbInit()` resolves, the provider loads
   `listBooks() + listSessions() + getActiveSessionRow()` in parallel and
   sets `ready=true` (`ready=false` until then avoids SSR hydration mismatch).
6. **`close`.** `dbClose()` posts `{ type: "close" }`, terminates the worker,
   and clears pending calls so the OPFS lock is released. Used by the dev
   wipe page; the next `dbInit()` boots a fresh worker.

## Schema (worker-owned, `PRAGMA user_version` migrations)

`MIGRATIONS[i]` upgrades v`i` → v`i+1`. Append-only — add new versions by
appending to `MIGRATIONS` in `public/sqlite/db-worker.js`:

| Version | Contents |
|---|---|
| v1 | `profiles`, `books`, `reading_sessions`, `active_session` + indexes. Sync-ready columns from the start (`updated_at`, `deleted_at`, text UUID ids). |
| v2 | Ownership axis: `books.ownership`; folds legacy `want-to-buy` / `already-bought` statuses. |
| v3 | Loan tracking: `books.loan_name`, `loan_date`, `loan_return_by`. |
| v4 | `covers(key, data, updated_at)` — legacy cover cache (pre-v6 rows; migrated lazily to OPFS on read, then deleted). |
| v5 | Ebooks: `books.kind` (`physical` default), `books.local_file_id` pointing at OPFS bytes (`local-books/<id>.bin`, separate from the SQLite file). |
| v6 | `cover_files(url_key, opfs_name, mime, bytes, updated_at)` — index over OPFS cover files (`covers/<sha256(url)>.bin`, raw bytes via `lib/covers/files.ts`); LRU-pruned to ~500 files / 100MB. |

All library rows for the pre-auth on-device profile use `user_id = 'local'`
(`USER_ID` in `lib/db/repository.ts`). Deletes are soft (`deleted_at`
tombstone + fresh `updated_at`) so sync can propagate them; remote tombstones
delete the local row (`applyRemoteBook` / `applyRemoteSession`).

## First run and fallback (`store/books.tsx`)

- **Returning user:** rows exist → `dataSource = "existing"`.
- **First launch, empty DB:** imports the legacy `localStorage` ledger
  (`bookkeeper:books:v1`, `bookkeeper:sessions:v1`,
  `bookkeeper:active-session:v1`), normalizes old statuses, writes each row
  into SQLite, then deletes the backup keys → `dataSource` is `"imported"`
  (had a backup) or `"fresh"` (empty shelf).
- **OPFS unavailable** (private mode, storage blocked, worker crash) **and**
  no open tab sharing the library: catches the `init` error, runs **in
  memory** (`dataSource = "memory"`, `dbError` set, writes skip
  persistence) so the app stays usable. A slow probe keeps watching — if a
  leader tab appears, this tab steps up to follower and reloads.

## Where the bytes live on the device

- **SQLite file:** Origin Private File System (OPFS), path
  `/bookkeeper.sqlite3` under the `opfs-sahpool` VFS. Per-origin, survives
  reloads, invisible to the user. Inspect via DevTools → Application →
  Storage → Origin private file system. Deleting site storage wipes it.
- **Ebook bytes:** also OPFS but **outside** SQLite, at
  `local-books/<id>.bin` (+ optional `<id>.cover`), managed by
  `lib/localbooks/files.ts`. Never sync. `navigator.storage.persist()` is
  requested on import (best-effort eviction protection).
- **Cover bytes:** also OPFS but **outside** SQLite, at
  `covers/<sha256(url)>.bin` (raw image bytes), managed by
  `lib/covers/files.ts` with the `cover_files` index in SQLite (mime, size,
  LRU stamp). Downloads over ~150KB are downscaled (longest edge 800px,
  JPEG q0.85) before storing — covers render at a few hundred pixels, so
  files stay in the tens-to-hundreds of KB. The repository keeps the
  data-URL string API, so renders are unchanged. Never sync.
- **`localStorage` (small prefs only, never the ledger):** theme
  (`lib/theme.ts`), sync high-water marks (`lib/sync/engine.ts`), sync status
  (`lib/sync/auto.ts`), onboarding flag (`lib/onboarding.ts`), library
  view/sort (`app/library/page.tsx`), local-book registry metadata
  (`lib/localbooks/store.ts`).

## Failure modes

- **Two tabs open:** the first tab to `dbInit()` owns the worker (leader);
  the second proxies its SQL to the leader over `BroadcastChannel`
  (`bookkeeper:db:v1`, `lib/db/bus.ts` + dual-mode `lib/db/client.ts`) and
  shows a "Connected via open tab" pill. Edits in either tab persist and
  propagate via `data-changed` → debounced `refresh()`. Close the leader
  and a follower promotes within seconds (heartbeat + `bye` handover).
  Cover/ebook OPFS *files* stay direct — only SQL is proxied.
- **Cloud schema drift:** Turso does not auto-migrate; new columns (loan,
  ebook) need the manual `ALTER TABLE` from the runbook below.
  The push route reports a clear message if drift recurs.

## Backups (JSON)

- `/backups` → Full backup downloads a versioned payload
  (`lib/db/backup.ts`: `{app, version, exportedAt, books, sessions,
  active, clocks}`) read straight from the on-device DB. The Books-only
  export is a human-readable list, not restorable.
- Restore merges by id with last-write-wins on the `updated_at` clocks:
  unknown ids insert, known ids update only when the backup clock is
  strictly newer — re-importing never clobbers. Orphan sessions (parent
  neither live nor restored) are dropped; a stale backup timer only fills
  an empty slot. Cover/ebook OPFS bytes are NOT in the file (cover URLs
  are, so images re-resolve on demand).
- Storage eviction: `ensurePersistentStorage()` runs once per boot after
  `dbInit()` (sticky per origin, best-effort).

## Cloud (Turso) ops runbook

Turso never auto-migrates — every on-device schema addition that syncs
needs a manual `ALTER TABLE` on the live database (Turso dashboard SQL
editor or `turso db shell`). Source of truth for the target schema:
`lib/db/ledger-schema.ts`. Migration history (all applied):

```sql
ALTER TABLE books ADD COLUMN ownership TEXT;
ALTER TABLE books ADD COLUMN loan_name TEXT;
ALTER TABLE books ADD COLUMN loan_date INTEGER;
ALTER TABLE books ADD COLUMN loan_return_by INTEGER;
ALTER TABLE books ADD COLUMN kind TEXT NOT NULL DEFAULT 'physical';
ALTER TABLE books ADD COLUMN local_file_id TEXT;
```

Procedure for the next column: add it to `ledger-schema.ts`, run the
`ALTER TABLE` above against Turso, then push — the `/api/push` route names
the missing column if drift recurs. Local-only tables (`cover_files`,
legacy `covers`) never need a server mirror.

## Dev helpers

- `/delete` (development only, `app/delete/page.tsx`): `dbClose()` to release
  the lock, clears `bookkeeper:*` keys, removes every OPFS entry, then
  reloads into a true first run. Cloud data untouched.
- Check schema version from the worker round-trip: `dbInit()` resolves
   `{ userVersion }` (currently 6).
- Upgrading SQLite: `npm i @sqlite.org/sqlite-wasm@<v>` — `predev` /
  `prebuild` re-vendor `public/sqlite/` automatically via
  `scripts/copy-sqlite-wasm.mjs`, and the Serwist revision tracks the
  installed version.
