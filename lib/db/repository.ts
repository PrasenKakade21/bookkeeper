/**
 * Typed repository over the OPFS SQLite worker.
 *
 * The worker owns the schema (PRAGMA user_version migrations); this module
 * maps between DB rows and the domain types in data/books.ts and store/books.tsx.
 * All functions are browser-only (they post to the worker) and no-ops on the
 * server — callers must invoke them from client components/effects.
 */

import type { Book, BookDetails, ReadingSession } from "@/data/books";
import { dbExec, dbQuery } from "./client";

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
  return {
    id: str(row.id),
    title: str(row.title),
    author: str(row.author),
    status: row.status as Book["status"],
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

/** All non-deleted sessions for the on-device profile, newest first. */
export async function listSessions(): Promise<ReadingSession[]> {
  const rows = await dbQuery<SessionRow>(
    `SELECT * FROM reading_sessions WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`,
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
    `INSERT INTO books (id, user_id, title, author, status, genre, total_pages,
       current_page, added_at, added_order, finished_month, cover_url,
       publish_year, details, cover, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    [
      book.id,
      USER_ID,
      book.title,
      book.author,
      book.status,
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
    ],
  );
}

/** Persist a full-book update (merge happened in the caller). */
export async function updateBookRow(book: Book): Promise<void> {
  await dbExec(
    `UPDATE books SET title = ?, author = ?, status = ?, genre = ?,
       total_pages = ?, current_page = ?, added_at = ?, added_order = ?,
       finished_month = ?, cover_url = ?, publish_year = ?, details = ?,
       cover = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
    [
      book.title,
      book.author,
      book.status,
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

export async function setActiveSessionRow(s: ActiveSessionRow): Promise<void> {
  await dbExec(
    `INSERT OR REPLACE INTO active_session (user_id, book_id, started_at, start_page)
     VALUES (?, ?, ?, ?)`,
    [USER_ID, s.bookId, s.startedAt, s.startPage],
  );
}

export async function clearActiveSessionRow(): Promise<void> {
  await dbExec(`DELETE FROM active_session WHERE user_id = ?`, [USER_ID]);
}
