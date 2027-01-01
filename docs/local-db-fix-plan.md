# Local DB fix plan (all six issues)

Decisions: leader-tab + BroadcastChannel for multi-tab, fix all six,
covers move to OPFS files, Turso migrations stay manual.

## 1. Multi-tab leader + proxy — SHIPPED

Problem: `opfs-sahpool` grants one tab the lock
(`public/sqlite/db-worker.js`). The loser runs in-memory
(`store/books.tsx`) but the UI still allows edits that vanish on reload.

Changes:
- New `lib/db/bus.ts`: `BroadcastChannel("bookkeeper:db:v1")` wrapper with
  request/response (`{reqId, type: init|exec|batch, sql, bind, statements}`)
  plus `hello / heartbeat / leader-alive / data-changed` messages.
- `lib/db/client.ts`: dual-mode. `dbInit()` first tries to own the Worker.
  On lock failure it becomes a follower: no Worker, proxies
  `dbQuery/dbExec/dbBatch` over the bus to the leader. Heartbeat timeout
  (~3s) retries `init` to promote when the leader tab closes.
  `BroadcastChannel` absent falls back to today's read-only memory mode.
- Leader tab: after every successful write path, posts `data-changed`;
  followers call `refresh()`.
- `public/sqlite/db-worker.js`: unchanged (only the leader spawns it).
- UI: `connected (leader)` / `connected via open tab (follower)` /
  `read-only: close other Bookkeeper tabs` (bus unsupported or leader dead).

Verify: two tabs open, edit in tab 2 persists after reload; close tab 1,
tab 2 promotes within seconds; kill leader mid-write, follower surfaces
an error instead of losing silently.

## 2. Surface write errors

Problem: every `insertBook`/`updateBookRow` call in `store/books.tsx`
catches and drops errors; optimistic state diverges silently.

Changes: keep optimistic UI, add `writeError: string | null` plus
`clearWriteError` to `BooksContext`. Repository keeps throwing; store sets
`writeError` ("Couldn't save 'Dune' — will retry on reload"). New
`components/DbErrorToast.tsx` in the app shell.

Verify: terminate worker mid-session, toast appears, reload reconciles.

## 3. Batched bulk writes — SHIPPED

Problem: CSV import writes one `exec` per book with `setTimeout(0)` yields
(`store/books.tsx`). Hundreds of round-trips.

Changes:
- Worker: new `{type: "batch", statements: [{sql, bind}]}` handler running
  `BEGIN; …each…; COMMIT` with `ROLLBACK` on failure.
- Client: `dbBatch(stmts)`, chunked ~200 statements per message.
- Repository: `bulkInsertBooks(books)`, `bulkInsertSessions(sessions)`.
- Store: `bulkAddBooks` builds rows, one state update, chunked bulk insert
  with the existing `onProgress` callback.

Verify: 1k-row CSV import timed before/after; progress bar still updates;
partial failure rolls back exactly one chunk and reports via toast.

## 4. Covers to OPFS files — shipped

Problem: `covers.data` holds ~3MB data URLs in SQLite (`lib/covers.ts`);
bloats the OPFS DB file and every proxied payload.

Changes (mirrors `lib/localbooks/files.ts`):
- New `lib/covers/files.ts`: `covers/<sha256(url)>.bin` in OPFS plus
  read/write/delete, data-URL parse/encode helpers (FNV filename fallback
  when `crypto.subtle` is unavailable).
- Worker `MIGRATION_V6`: `cover_files(url_key PRIMARY KEY, opfs_name,
  mime, bytes, updated_at)`; old `covers` table kept for lazy migration:
  `getCoverData` hits OPFS first (with LRU touch), falls back to old
  `data` once (writes it to OPFS, deletes the row). `putCoverData` writes
  bytes to OPFS + upserts the index, then LRU-prunes (~500 files / 100MB).
- `repository.get/putCoverData` reworked to bytes-through-OPFS; the
  data-URL string API is unchanged, so `lib/covers.ts` and components
  needed no changes.

Verified: `node --check` worker, eslint + `tsc --noEmit` clean, esbuild
round-trip test of `files.ts` in node (exact data-URL preservation incl.
200KB multi-chunk path, sha256 filenames). `local-storage.md` updated
(v6, `userVersion` 6).

Follow-up: covers are downscaled on write (`maybeCompressDataUrl` in
`lib/covers/files.ts`, called at the top of `putCoverData` so fresh
downloads and lazy-migrated legacy rows both shrink) — longest edge
800px, JPEG q0.85 on white; files under ~150KB, undecodable sources, and
non-DOM contexts pass through untouched, and compression never returns
more bytes than the input. Verified with an esbuild + node pass-through
test (no-DOM fallback returns input byte-identical).

Forward-compat note for Phase 1: OPFS files are per-origin and readable
from every tab — only SQL needs the leader proxy, cover file I/O can stay
direct on followers.

## 5. Automate WASM vendoring — SHIPPED

Problem: `public/sqlite/sqlite3.mjs/.wasm` (~1.5MB) are hand-copied from
`node_modules/@sqlite.org/sqlite-wasm/dist/` and revision-pinned by hand
(`app/serwist/[path]/route.ts`).

Changes (mirrors `scripts/copy-pdf-worker.mjs`): new
`scripts/copy-sqlite-wasm.mjs` copying
`dist/index.mjs → public/sqlite/sqlite3.mjs` and
`dist/sqlite3.wasm → public/sqlite/sqlite3.wasm`, warning when the
installed version drifts from the `package.json` spec. Wired into
`predev`/`prebuild`. The Serwist revision derives from the installed
package version instead of a hardcoded string. Generated files stay
committed (dev/build flows that bypass the npm hooks still work); the
per-run copy is what guarantees they never desync.

Verify: delete generated files, `npm run predev` regenerates; build
passes; offline PWA still serves the engine.

## 6. Backup/export + persist — SHIPPED

Problem: OPFS is invisible; without sync, browser eviction wipes the
library. `persist()` is only requested on ebook import.

Changes:
- Call `ensurePersistentStorage()` once after successful `dbInit()`.
- New `lib/db/backup.ts`: versioned JSON export
  `{version, exportedAt, books, sessions, active}` downloaded from Profile
  ("Download backup"), plus import merging by id with LWW clocks via the
  Phase-3 bulk path.
- Server stays manual: pending `ALTER TABLE` SQL lives in
  `local-storage.md` as the ops runbook.

Verify: export, `/delete` wipe, import restores shelf; `persist()`
resolves true in Chrome.

Shipped as: `ensurePersistentStorage()` after `dbInit()` in
`store/books.tsx`; new `lib/db/backup.ts` (versioned export incl. clocks,
LWW `selectWinners`, bulk-upsert restore via new
`bulkUpsertSyncBooks/Sessions` + `getLiveLocalBookIds` in the
repository); export/restore UI on `/backups` (downloads already lived
there, so restore went next to them rather than Profile — export now
reads the DB via `buildDeviceBackup` instead of screen state); runbook in
`local-storage.md`. Verified: eslint + tsc clean, esbuild/node test of
`isDeviceBackup` + `selectWinners`. Browser round-trip (export → /delete
wipe → import) is manual.

## Order

Phase 2 + 3 → Phase 1 → Phase 4 → Phase 5 + 6.
