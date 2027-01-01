/**
 * Typed repository over the OPFS SQLite worker.
 *
 * The worker owns the schema (PRAGMA user_version migrations); this module
 * maps between DB rows and the domain types in data/books.ts and store/books.tsx.
 * All functions are browser-only (they post to the worker) and no-ops on the
 * server — callers must invoke them from client components/effects.
 */

import type { Book, BookDetails, ReadingSession } from "@/data/books";
import { hasLoan, normalizeBookAxes } from "@/data/books";
import { dbBatch, dbExec, dbQuery } from "./client";
import type { DbStatement } from "./client";
import {
  coverDataUrl,
  coverFileName,
  deleteCoverFile,
  maybeCompressDataUrl,
  parseDataUrl,
  readCoverBytes,
  writeCoverFile,
} from "@/lib/covers/files";
import type { SyncBook, SyncSession } from "@/lib/sync/protocol";

/** Mirrors ActiveSession in store/books.tsx (duplicated to avoid a store cycle). */
export interface ActiveSessionRow {
  bookId: string;
  startedAt: number;
  startPage: number;
}

const USER_ID = "local";

type BookRow = Record<string, unknown>;
type SessionRow = Record<string, unknown>;
type ActiveRow = Record<string, unknown>;

function num(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function optNum(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

function optStr(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function parseCover(raw: unknown): Book["cover"] {
  const fallback: Book["cover"] = {
    bg: "#eef2e8",
    band: "#435c46",
    ink: "#2b2a26",
    sub: "#6b675e",
    motif: "columns",
  };
  if (typeof raw !== "string" || raw.length === 0) return fallback;
  try {
    const c = JSON.parse(raw) as Partial<Book["cover"]>;
    if (typeof c.bg !== "string" || typeof c.band !== "string") return fallback;
    const motif =
      c.motif === "columns" ||
      c.motif === "orbit" ||
      c.motif === "waves" ||
      c.motif === "sun" ||
      c.motif === "grid" ||
      c.motif === "arch"
        ? c.motif
        : "columns";
    return {
      bg: c.bg,
      band: c.band,
      ink: typeof c.ink === "string" ? c.ink : fallback.ink,
      sub: typeof c.sub === "string" ? c.sub : fallback.sub,
      motif,
      smallCapsTop: typeof c.smallCapsTop === "string" ? c.smallCapsTop : undefined,
    };
  } catch {
    return fallback;
  }
}

function parseDetails(raw: unknown): BookDetails | null | undefined {
  if (raw == null) return null;
  if (typeof raw !== "string" || raw.length === 0) return null;
  try {
    const d = JSON.parse(raw) as BookDetails;
    if (typeof d !== "object" || d === null) return null;
    return d;
  } catch {
    return null;
  }
}

export function rowToBook(row: BookRow): Book {
  // Pre-v2 rows/columns: `status` may still hold "want-to-buy" /
  // "already-bought" and `ownership` may be missing — fold both axes.
  const axes = normalizeBookAxes(row.status, row.ownership);
  const book: Book = {
    id: str(row.id),
    title: str(row.title),
    author: str(row.author),
    status: axes.status,
    kind: row.kind === "ebook" ? "ebook" : "physical",
    genre: str(row.genre, "Fiction"),
    totalPages: num(row.total_pages),
    currentPage: num(row.current_page),
    addedAt: str(row.added_at),
    addedOrder: num(row.added_order),
    finishedMonth: optNum(row.finished_month),
    coverUrl: optStr(row.cover_url),
    publishYear: typeof row.publish_year === "number" ? row.publish_year : null,
    details: parseDetails(row.details),
    cover: parseCover(row.cover),
  };
  if (axes.ownership) book.ownership = axes.ownership;
  // Ebooks link to imported file bytes on this device (re-attachable).
  const fileId = optStr(row.local_file_id)?.trim();
  if (book.kind === "ebook" && fileId) book.localFileId = fileId;
  // Loan fields only apply to lent/borrowed; anything else is stale data.
  if (hasLoan(book.ownership)) {
    const name = optStr(row.loan_name)?.trim();
    if (name) book.loanName = name;
    const date = optNum(row.loan_date);
    if (date != null) book.loanDate = date;
    const due = optNum(row.loan_return_by);
    if (due != null) book.loanReturnBy = due;
  }
  return book;
}

export function rowToSession(row: SessionRow): ReadingSession {
  return {
    id: str(row.id),
    bookId: str(row.book_id),
    fromPage: num(row.from_page),
    toPage: num(row.to_page),
    pages: num(row.pages),
    minutes: num(row.minutes),
    createdAt: num(row.created_at),
  };
}

function rowToActive(row: ActiveRow): ActiveSessionRow {
  return {
    bookId: str(row.book_id),
    startedAt: num(row.started_at),
    startPage: num(row.start_page),
  };
}

/** All non-deleted books for the on-device profile, oldest first. */
export async function listBooks(): Promise<Book[]> {
  const rows = await dbQuery<BookRow>(
    `SELECT * FROM books WHERE user_id = ? AND deleted_at IS NULL ORDER BY added_order ASC, title ASC`,
    [USER_ID],
  );
  return rows.map(rowToBook);
}

/** All non-deleted sessions for the on-device profile, newest first. The rowid
    tiebreak keeps legacy rows with missing/zero created_at in newest-first
    insertion order instead of an arbitrary one. */
export async function listSessions(): Promise<ReadingSession[]> {
  const rows = await dbQuery<SessionRow>(
    `SELECT * FROM reading_sessions WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC, rowid DESC`,
    [USER_ID],
  );
  return rows.map(rowToSession);
}

export async function getActiveSessionRow(): Promise<ActiveSessionRow | null> {
  const rows = await dbQuery<ActiveRow>(`SELECT * FROM active_session WHERE user_id = ?`, [
    USER_ID,
  ]);
  return rows.length > 0 ? rowToActive(rows[0]) : null;
}

const BOOK_INSERT_SQL = `INSERT INTO books (id, user_id, title, author, status, ownership, genre, total_pages,
   current_page, added_at, added_order, finished_month, cover_url,
   publish_year, details, cover, updated_at, deleted_at,
   loan_name, loan_date, loan_return_by, kind, local_file_id)
 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`;

function bookInsertBind(book: Book, now: number): DbStatement["bind"] {
  return [
    book.id,
    USER_ID,
    book.title,
    book.author,
    book.status,
    book.ownership ?? null,
    book.genre,
    book.totalPages,
    book.currentPage,
    book.addedAt,
    book.addedOrder,
    book.finishedMonth ?? null,
    book.coverUrl ?? null,
    book.publishYear ?? null,
    book.details ? JSON.stringify(book.details) : null,
    JSON.stringify(book.cover),
    now,
    book.loanName ?? null,
    book.loanDate ?? null,
    book.loanReturnBy ?? null,
    book.kind,
    book.localFileId ?? null,
  ];
}

export async function insertBook(book: Book): Promise<void> {
  await dbExec(BOOK_INSERT_SQL, bookInsertBind(book, Date.now()));
}

/** Persist a full-book update (merge happened in the caller). */
export async function updateBookRow(book: Book): Promise<void> {
  await dbExec(
    `UPDATE books SET title = ?, author = ?, status = ?, ownership = ?, genre = ?,
       total_pages = ?, current_page = ?, added_at = ?, added_order = ?,
       finished_month = ?, cover_url = ?, publish_year = ?, details = ?,
       cover = ?, updated_at = ?, loan_name = ?, loan_date = ?,
       loan_return_by = ?, kind = ?, local_file_id = ? WHERE id = ? AND user_id = ?`,
    [
      book.title,
      book.author,
      book.status,
      book.ownership ?? null,
      book.genre,
      book.totalPages,
      book.currentPage,
      book.addedAt,
      book.addedOrder,
      book.finishedMonth ?? null,
      book.coverUrl ?? null,
      book.publishYear ?? null,
      book.details ? JSON.stringify(book.details) : null,
      JSON.stringify(book.cover),
      Date.now(),
      book.loanName ?? null,
      book.loanDate ?? null,
      book.loanReturnBy ?? null,
      book.kind,
      book.localFileId ?? null,
      book.id,
      USER_ID,
    ],
  );
}

const SESSION_INSERT_SQL = `INSERT INTO reading_sessions (id, user_id, book_id, from_page, to_page,
   pages, minutes, created_at, updated_at, deleted_at)
 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`;

function sessionInsertBind(session: ReadingSession, now: number): DbStatement["bind"] {
  return [
    session.id,
    USER_ID,
    session.bookId,
    session.fromPage,
    session.toPage,
    session.pages,
    session.minutes,
    session.createdAt,
    now,
  ];
}

export async function insertSession(session: ReadingSession): Promise<void> {
  await dbExec(SESSION_INSERT_SQL, sessionInsertBind(session, Date.now()));
}

/**
 * Bulk inserts, chunked (~200 statements per worker round-trip) inside one
 * transaction per chunk. A failed chunk falls back to row-by-row writes so
 * one bad row can't sink the whole import; callers get inserted/failed
 * counts and per-chunk progress for the progress bar.
 */
const BULK_CHUNK_SIZE = 200;

async function bulkInsert(
  statements: DbStatement[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ inserted: number; failed: number }> {
  let inserted = 0;
  let failed = 0;
  const total = statements.length;
  for (let i = 0; i < total; i += BULK_CHUNK_SIZE) {
    const chunk = statements.slice(i, i + BULK_CHUNK_SIZE);
    try {
      await dbBatch(chunk);
      inserted += chunk.length;
    } catch {
      // One bad row (e.g. duplicate id) must not sink the chunk — retry
      // each statement alone and count exactly what failed.
      for (const stmt of chunk) {
        try {
          await dbExec(stmt.sql, stmt.bind);
          inserted += 1;
        } catch {
          failed += 1;
        }
      }
    }
    onProgress?.(Math.min(i + BULK_CHUNK_SIZE, total), total);
    // Yield so the progress bar paints between chunks on large imports.
    await new Promise((r) => setTimeout(r, 0));
  }
  return { inserted, failed };
}

export async function bulkInsertBooks(
  books: Book[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ inserted: number; failed: number }> {
  const now = Date.now();
  return bulkInsert(
    books.map((book) => ({ sql: BOOK_INSERT_SQL, bind: bookInsertBind(book, now) })),
    onProgress,
  );
}

export async function bulkInsertSessions(
  sessions: ReadingSession[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ inserted: number; failed: number }> {
  const now = Date.now();
  return bulkInsert(
    sessions.map((session) => ({
      sql: SESSION_INSERT_SQL,
      bind: sessionInsertBind(session, now),
    })),
    onProgress,
  );
}

export async function setActiveSessionRow(s: ActiveSessionRow): Promise<void> {  await dbExec(
    `INSERT OR REPLACE INTO active_session (user_id, book_id, started_at, start_page)
     VALUES (?, ?, ?, ?)`,
    [USER_ID, s.bookId, s.startedAt, s.startPage],
  );
}

export async function clearActiveSessionRow(): Promise<void> {
  await dbExec(`DELETE FROM active_session WHERE user_id = ?`, [USER_ID]);
}

/**
 * Soft-delete one book for the on-device profile: tombstones the book row
 * and all of its reading sessions (fresh updated_at so the tombstones push
 * on the next sync) and drops a matching in-progress session. Scoped to
 * this profile's user_id so no other user's rows can be touched.
 */
export async function softDeleteBook(id: string): Promise<void> {
  const now = Date.now();
  await dbExec(
    `UPDATE books SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
    [now, now, id, USER_ID],
  );
  await dbExec(
    `UPDATE reading_sessions SET deleted_at = ?, updated_at = ? WHERE book_id = ? AND user_id = ?`,
    [now, now, id, USER_ID],
  );
  await dbExec(`DELETE FROM active_session WHERE user_id = ? AND book_id = ?`, [
    USER_ID,
    id,
  ]);
}

// ---------------------------------------------------------------------------
// Sync: dirty reads + last-write-wins apply.
// ---------------------------------------------------------------------------

function rowToSyncBook(row: BookRow): SyncBook {
  const axes = normalizeBookAxes(row.status, row.ownership);
  const loan = hasLoan(axes.ownership);
  return {
    id: str(row.id),
    title: str(row.title),
    author: str(row.author),
    status: axes.status,
    ownership: axes.ownership ?? null,
    loanName: loan && typeof row.loan_name === "string" ? row.loan_name : null,
    loanDate: loan && typeof row.loan_date === "number" ? row.loan_date : null,
    loanReturnBy:
      loan && typeof row.loan_return_by === "number" ? row.loan_return_by : null,
    kind: row.kind === "ebook" ? "ebook" : "physical",
    localFileId: typeof row.local_file_id === "string" ? row.local_file_id : null,
    genre: str(row.genre, ""),
    totalPages: num(row.total_pages),
    currentPage: num(row.current_page),
    addedAt: str(row.added_at),
    addedOrder: num(row.added_order),
    finishedMonth: typeof row.finished_month === "number" ? row.finished_month : null,
    coverUrl: typeof row.cover_url === "string" ? row.cover_url : null,
    publishYear: typeof row.publish_year === "number" ? row.publish_year : null,
    detailsJson: typeof row.details === "string" ? (row.details as string) : null,
    coverJson: typeof row.cover === "string" ? (row.cover as string) : "{}",
    updatedAt: num(row.updated_at),
    deletedAt: typeof row.deleted_at === "number" ? row.deleted_at : null,
  };
}

function rowToSyncSession(row: SessionRow): SyncSession {
  return {
    id: str(row.id),
    bookId: str(row.book_id),
    fromPage: num(row.from_page),
    toPage: num(row.to_page),
    pages: num(row.pages),
    minutes: num(row.minutes),
    createdAt: num(row.created_at),
    updatedAt: num(row.updated_at),
    deletedAt: typeof row.deleted_at === "number" ? row.deleted_at : null,
  };
}

/** Rows changed since `since` (strictly greater), including tombstones. */
export async function listDirtyBooks(since: number): Promise<SyncBook[]> {
  const rows = await dbQuery<BookRow>(
    `SELECT * FROM books WHERE user_id = ? AND updated_at > ? ORDER BY updated_at ASC`,
    [USER_ID, since],
  );
  return rows.map(rowToSyncBook);
}

/** Rows changed since `since` (strictly greater), including tombstones. */
export async function listDirtySessions(since: number): Promise<SyncSession[]> {
  const rows = await dbQuery<SessionRow>(
    `SELECT * FROM reading_sessions WHERE user_id = ? AND updated_at > ? ORDER BY updated_at ASC`,
    [USER_ID, since],
  );
  return rows.map(rowToSyncSession);
}

/** Local updated_at clocks, for client-side last-write-wins comparison. */
export async function getLocalBookClocks(): Promise<Map<string, number>> {
  const rows = await dbQuery<BookRow>(`SELECT id, updated_at FROM books WHERE user_id = ?`, [
    USER_ID,
  ]);
  return new Map(rows.map((r) => [str(r.id), num(r.updated_at)]));
}

/** Local updated_at clocks, for client-side last-write-wins comparison. */
export async function getLocalSessionClocks(): Promise<Map<string, number>> {
  const rows = await dbQuery<SessionRow>(
    `SELECT id, updated_at FROM reading_sessions WHERE user_id = ?`,
    [USER_ID],
  );
  return new Map(rows.map((r) => [str(r.id), num(r.updated_at)]));
}

function syncBookToColumns(b: SyncBook): (string | number | null)[] {
  // Old payloads (and old server rows) may carry legacy statuses and no
  // ownership — fold into the two axes before writing. Pre-ebook payloads
  // omit kind and default to physical.
  const axes = normalizeBookAxes(b.status, b.ownership);
  const loan = hasLoan(axes.ownership);
  const kind = b.kind === "ebook" ? "ebook" : "physical";
  const fileId = kind === "ebook" && typeof b.localFileId === "string" ? b.localFileId : null;
  return [
    b.id,
    USER_ID,
    b.title,
    b.author,
    axes.status,
    axes.ownership ?? null,
    b.genre,
    b.totalPages,
    b.currentPage,
    b.addedAt,
    b.addedOrder,
    b.finishedMonth,
    b.coverUrl,
    b.publishYear,
    b.detailsJson,
    b.coverJson,
    b.updatedAt,
    b.deletedAt,
    loan && typeof b.loanName === "string" ? b.loanName : null,
    loan && typeof b.loanDate === "number" ? b.loanDate : null,
    loan && typeof b.loanReturnBy === "number" ? b.loanReturnBy : null,
    kind,
    fileId,
  ];
}

/**
 * Upsert a book from the server (without deleting the existing row, which
 * would ON DELETE CASCADE reading_sessions and active_session). Caller must
 * have already applied last-write-wins (incoming.updatedAt > local clock,
 * or unknown locally). A server tombstone (deletedAt != null) deletes the
 * local row instead.
 */
const REMOTE_BOOK_UPSERT_SQL = `INSERT INTO books (id, user_id, title, author, status, ownership, genre,
   total_pages, current_page, added_at, added_order, finished_month,
   cover_url, publish_year, details, cover, updated_at, deleted_at,
   loan_name, loan_date, loan_return_by, kind, local_file_id)
 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
 ON CONFLICT(id) DO UPDATE SET
   user_id = excluded.user_id,
   title = excluded.title,
   author = excluded.author,
   status = excluded.status,
   ownership = excluded.ownership,
   genre = excluded.genre,
   total_pages = excluded.total_pages,
   current_page = excluded.current_page,
   added_at = excluded.added_at,
   added_order = excluded.added_order,
   finished_month = excluded.finished_month,
   cover_url = excluded.cover_url,
   publish_year = excluded.publish_year,
   details = excluded.details,
   cover = excluded.cover,
   updated_at = excluded.updated_at,
   deleted_at = excluded.deleted_at,
   loan_name = excluded.loan_name,
   loan_date = excluded.loan_date,
   loan_return_by = excluded.loan_return_by,
   kind = excluded.kind,
   local_file_id = excluded.local_file_id`;

export async function applyRemoteBook(b: SyncBook): Promise<void> {
  if (b.deletedAt != null) {
    await dbExec(`DELETE FROM books WHERE id = ? AND user_id = ?`, [b.id, USER_ID]);
    return;
  }
  await dbExec(REMOTE_BOOK_UPSERT_SQL, syncBookToColumns(b));
}

/**
 * Batched version of applyRemoteBook for restores (LWW pre-filtered by the
 * caller). Same chunked-transaction runner as the import bulk path.
 */
export async function bulkUpsertSyncBooks(
  books: SyncBook[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ inserted: number; failed: number }> {
  return bulkInsert(
    books.map((b) => ({ sql: REMOTE_BOOK_UPSERT_SQL, bind: syncBookToColumns(b) })),
    onProgress,
  );
}

/**
 * Insert-or-replace a session from the server (LWW checked by caller).
 * Tombstones delete the local row. Sessions whose book is unknown locally
 * are skipped — the book pull always runs first, so a missing book means
 * the parent is deleted and the orphan would violate the FK.
 */
export async function applyRemoteSession(s: SyncSession): Promise<void> {
  if (s.deletedAt != null) {
    await dbExec(`DELETE FROM reading_sessions WHERE id = ? AND user_id = ?`, [
      s.id,
      USER_ID,
    ]);
    return;
  }
  const parent = await dbQuery<BookRow>(`SELECT id FROM books WHERE id = ? AND user_id = ?`, [
    s.bookId,
    USER_ID,
  ]);
  if (parent.length === 0) return;
  await dbExec(REMOTE_SESSION_UPSERT_SQL, remoteSessionUpsertBind(s));
}

const REMOTE_SESSION_UPSERT_SQL = `INSERT INTO reading_sessions (id, user_id, book_id, from_page,
   to_page, pages, minutes, created_at, updated_at, deleted_at)
 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
 ON CONFLICT(id) DO UPDATE SET
   user_id = excluded.user_id,
   book_id = excluded.book_id,
   from_page = excluded.from_page,
   to_page = excluded.to_page,
   pages = excluded.pages,
   minutes = excluded.minutes,
   created_at = excluded.created_at,
   updated_at = excluded.updated_at,
   deleted_at = excluded.deleted_at`;

function remoteSessionUpsertBind(s: SyncSession): DbStatement["bind"] {
  return [
    s.id,
    USER_ID,
    s.bookId,
    s.fromPage,
    s.toPage,
    s.pages,
    s.minutes,
    s.createdAt,
    s.updatedAt,
    s.deletedAt,
  ];
}

/**
 * Batched version of applyRemoteSession for restores. No per-row parent
 * check here — the caller pre-filters orphans (bulk path has no FK-safe
 * fallback; a violating chunk would fail row-by-row and still violate).
 */
export async function bulkUpsertSyncSessions(
  sessions: SyncSession[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ inserted: number; failed: number }> {
  return bulkInsert(
    sessions.map((s) => ({ sql: REMOTE_SESSION_UPSERT_SQL, bind: remoteSessionUpsertBind(s) })),
    onProgress,
  );
}

/** Ids of live (non-deleted) local books — restores use it to drop orphans. */
export async function getLiveLocalBookIds(): Promise<Set<string>> {
  const rows = await dbQuery<BookRow>(
    `SELECT id FROM books WHERE user_id = ? AND deleted_at IS NULL`,
    [USER_ID],
  );
  return new Set(rows.map((r) => str(r.id)));
}

/**
 * Local-only cover-image cache. Bytes live in OPFS files (`covers/*.bin`,
 * see lib/covers/files.ts); SQLite keeps only the `cover_files` index, so
 * multi-MB blobs never touch the worker postMessage channel. Rows written
 * before v6 still sit in the legacy `covers` table and are migrated lazily
 * on read. Never synced, never leaves the device. Orphaned files/rows (book
 * deleted, URL changed) are harmless leftover cache — keyed by URL, they may
 * serve a future book; the LRU prune below bounds total size.
 *
 * The data-URL string API is unchanged, so lib/covers.ts and the <img>
 * render path need no changes.
 */

/** LRU caps for the on-device cover cache. */
const COVER_MAX_FILES = 500;
const COVER_MAX_BYTES = 100 * 1024 * 1024;

type CoverFileRow = Record<string, unknown>;

const COVER_FILE_UPSERT = `INSERT INTO cover_files (url_key, opfs_name, mime, bytes, updated_at)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(url_key) DO UPDATE SET opfs_name = excluded.opfs_name,
    mime = excluded.mime, bytes = excluded.bytes, updated_at = excluded.updated_at`;

export async function getCoverData(key: string): Promise<string | null> {
  const rows = await dbQuery<CoverFileRow>(
    `SELECT opfs_name, mime FROM cover_files WHERE url_key = ? LIMIT 1`,
    [key],
  );
  const name = rows[0]?.opfs_name;
  if (typeof name === "string" && name.length > 0) {
    try {
      const bytes = await readCoverBytes(name);
      const dataUrl = coverDataUrl(str(rows[0]?.mime, "image/jpeg"), bytes);
      try {
        await dbExec(`UPDATE cover_files SET updated_at = ? WHERE url_key = ?`, [
          Date.now(),
          key,
        ]);
      } catch {
        // LRU touch is best effort — the read already succeeded.
      }
      return dataUrl;
    } catch {
      // Orphaned index row (file gone) — drop it, fall through to legacy.
      try {
        await dbExec(`DELETE FROM cover_files WHERE url_key = ?`, [key]);
      } catch {
        // Row stays; the file read above will fail the same way next time.
      }
    }
  }
  // Legacy path: pre-v6 rows live in covers.data — migrate once to OPFS
  // (via putCoverData, so they get compressed like fresh downloads).
  const legacy = await dbQuery<BookRow>(`SELECT data FROM covers WHERE key = ? LIMIT 1`, [
    key,
  ]);
  const raw = legacy[0]?.data;
  if (typeof raw !== "string" || raw.length === 0) return null;
  try {
    await putCoverData(key, raw);
  } catch {
    // Migration failed mid-way — the legacy bytes are still renderable.
  }
  return raw;
}

export async function putCoverData(key: string, data: string): Promise<void> {
  const parsed = parseDataUrl(await maybeCompressDataUrl(data));
  if (!parsed) throw new Error("Cover is not a base64 data URL.");
  const name = await coverFileName(key);
  await writeCoverFile(name, parsed.bytes);
  await dbExec(COVER_FILE_UPSERT, [
    key,
    name,
    parsed.mime,
    parsed.bytes.byteLength,
    Date.now(),
  ]);
  try {
    await dbExec(`DELETE FROM covers WHERE key = ?`, [key]);
  } catch {
    // Legacy duplicate stays — the next read migrates (then deletes) it.
  }
  try {
    await pruneCoverFiles();
  } catch {
    // Prune is best effort — the put above already succeeded.
  }
}

/** Evict least-recently-used covers while over the file/size caps. */
async function pruneCoverFiles(): Promise<void> {
  const rows = await dbQuery<CoverFileRow>(
    `SELECT url_key, opfs_name, bytes FROM cover_files ORDER BY updated_at ASC`,
  );
  let files = rows.length;
  let bytes = rows.reduce((sum, r) => sum + num(r.bytes), 0);
  for (const row of rows) {
    if (files <= COVER_MAX_FILES && bytes <= COVER_MAX_BYTES) break;
    const urlKey = str(row.url_key);
    const name = str(row.opfs_name);
    if (urlKey.length === 0 || name.length === 0) continue;
    await deleteCoverFile(name);
    try {
      await dbExec(`DELETE FROM cover_files WHERE url_key = ?`, [urlKey]);
    } catch {
      // File already gone; a repeat prune retries the row delete.
      continue;
    }
    files -= 1;
    bytes -= num(row.bytes);
  }
}
