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
import { dbExec, dbQuery } from "./client";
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

export async function insertBook(book: Book): Promise<void> {
  const now = Date.now();
  await dbExec(
    `INSERT INTO books (id, user_id, title, author, status, ownership, genre, total_pages,
       current_page, added_at, added_order, finished_month, cover_url,
       publish_year, details, cover, updated_at, deleted_at,
       loan_name, loan_date, loan_return_by, kind, local_file_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
    [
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
    ],
  );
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

export async function insertSession(session: ReadingSession): Promise<void> {
  const now = Date.now();
  await dbExec(
    `INSERT INTO reading_sessions (id, user_id, book_id, from_page, to_page,
       pages, minutes, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    [
      session.id,
      USER_ID,
      session.bookId,
      session.fromPage,
      session.toPage,
      session.pages,
      session.minutes,
      session.createdAt,
      now,
    ],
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
 * Insert-or-replace a book from the server. Caller must have already applied
 * last-write-wins (incoming.updatedAt > local clock, or unknown locally).
 * A server tombstone (deletedAt != null) deletes the local row instead.
 */
export async function applyRemoteBook(b: SyncBook): Promise<void> {
  if (b.deletedAt != null) {
    await dbExec(`DELETE FROM books WHERE id = ? AND user_id = ?`, [b.id, USER_ID]);
    return;
  }
  await dbExec(
    `INSERT OR REPLACE INTO books (id, user_id, title, author, status, ownership, genre,
       total_pages, current_page, added_at, added_order, finished_month,
       cover_url, publish_year, details, cover, updated_at, deleted_at,
       loan_name, loan_date, loan_return_by, kind, local_file_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    syncBookToColumns(b),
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
  await dbExec(
    `INSERT OR REPLACE INTO reading_sessions (id, user_id, book_id, from_page,
       to_page, pages, minutes, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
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
    ],
  );
}

/**
 * Local-only cover-image cache (the `covers` table). Bytes are keyed by
 * remote URL and refetchable from book.cover_url, so they are never synced
 * and never leave the device. Orphaned rows (book deleted, URL changed) are
 * harmless leftover cache — keyed by URL, they may serve a future book.
 */
export async function getCoverData(key: string): Promise<string | null> {
  const rows = await dbQuery<BookRow>(`SELECT data FROM covers WHERE key = ? LIMIT 1`, [
    key,
  ]);
  const v = rows[0]?.data;
  return typeof v === "string" && v.length > 0 ? v : null;
}

export async function putCoverData(key: string, data: string): Promise<void> {
  await dbExec(
    `INSERT INTO covers (key, data, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    [key, data, Date.now()],
  );
}
