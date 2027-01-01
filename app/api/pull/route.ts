/**
 * POST /api/pull — rows changed since the client's high-water mark.
 * Body: { since: number, booksCursor?, sessionsCursor?, includeBooks?, includeSessions? }.
 * Paginates deterministically by (updatedAt ASC, id ASC); LWW is applied client-side.
 */

import { NextResponse } from "next/server";
import { applyRefreshedCookies, getServerSession } from "@/lib/auth";
import { litebase } from "@/lib/litebase";
import {
  SYNC_PAGE_LIMIT,
  type PullBody,
  type PullResult,
  type SyncBook,
  type SyncCursor,
  type SyncSession,
} from "@/lib/sync/protocol";

const BOOKS_SELECT_COLS = `id, title, author, status, ownership, loan_name, loan_date,
  loan_return_by, kind, local_file_id, genre, total_pages, current_page,
  added_at, added_order, finished_month, cover_url, publish_year,
  details, cover, updated_at, deleted_at`;

const SESSIONS_SELECT_COLS = `id, book_id, from_page, to_page, pages, minutes,
  created_at, updated_at, deleted_at`;

function parseCursor(raw: unknown): SyncCursor | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Partial<SyncCursor>;
  if (
    typeof c.updatedAt === "number" &&
    Number.isFinite(c.updatedAt) &&
    c.updatedAt >= 0 &&
    typeof c.id === "string"
  ) {
    return { updatedAt: c.updatedAt, id: c.id };
  }
  return null;
}

function toNum(v: unknown, fallback = 0): number {
  if (v === null || v === undefined) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toOptNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toStr(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function toOptStr(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in to sync." }, { status: 401 });
  }
  const userId = session.user.id;

  let since = 0;
  let booksCursor: SyncCursor | null = null;
  let sessionsCursor: SyncCursor | null = null;
  let includeBooks = true;
  let includeSessions = true;
  try {
    const body = (await req.json()) as Partial<PullBody>;
    if (typeof body.since === "number" && Number.isFinite(body.since) && body.since >= 0) {
      since = body.since;
    }
    booksCursor = parseCursor(body.booksCursor);
    sessionsCursor = parseCursor(body.sessionsCursor);
    if (body.includeBooks === false) includeBooks = false;
    if (body.includeSessions === false) includeSessions = false;
  } catch {
    since = 0;
  }

  const pageLimit = SYNC_PAGE_LIMIT + 1;

  const bookRows = includeBooks
    ? (
        await (booksCursor
          ? litebase.sql<Record<string, unknown>>(
              `SELECT ${BOOKS_SELECT_COLS}
               FROM books
               WHERE user_id = $1
                 AND (updated_at > $2 OR (updated_at = $2 AND id > $3))
               ORDER BY updated_at ASC, id ASC
               LIMIT $4`,
              [userId, booksCursor.updatedAt, booksCursor.id, pageLimit],
            )
          : litebase.sql<Record<string, unknown>>(
              `SELECT ${BOOKS_SELECT_COLS}
               FROM books
               WHERE user_id = $1 AND updated_at > $2
               ORDER BY updated_at ASC, id ASC
               LIMIT $3`,
              [userId, since, pageLimit],
            ))
      ).rows
    : [];

  const sessionRows = includeSessions
    ? (
        await (sessionsCursor
          ? litebase.sql<Record<string, unknown>>(
              `SELECT ${SESSIONS_SELECT_COLS}
               FROM reading_sessions
               WHERE user_id = $1
                 AND (updated_at > $2 OR (updated_at = $2 AND id > $3))
               ORDER BY updated_at ASC, id ASC
               LIMIT $4`,
              [userId, sessionsCursor.updatedAt, sessionsCursor.id, pageLimit],
            )
          : litebase.sql<Record<string, unknown>>(
              `SELECT ${SESSIONS_SELECT_COLS}
               FROM reading_sessions
               WHERE user_id = $1 AND updated_at > $2
               ORDER BY updated_at ASC, id ASC
               LIMIT $3`,
              [userId, since, pageLimit],
            ))
      ).rows
    : [];

  const hasMoreBooks = bookRows.length > SYNC_PAGE_LIMIT;
  const hasMoreSessions = sessionRows.length > SYNC_PAGE_LIMIT;
  const bookPage = hasMoreBooks ? bookRows.slice(0, SYNC_PAGE_LIMIT) : bookRows;
  const sessionPage = hasMoreSessions ? sessionRows.slice(0, SYNC_PAGE_LIMIT) : sessionRows;

  const books: SyncBook[] = bookPage.map((r) => ({
    id: toStr(r.id),
    title: toStr(r.title),
    author: toStr(r.author),
    status: toStr(r.status, "want-to-read"),
    ownership: toOptStr(r.ownership),
    loanName: toOptStr(r.loan_name),
    loanDate: toOptNum(r.loan_date),
    loanReturnBy: toOptNum(r.loan_return_by),
    kind: toOptStr(r.kind),
    localFileId: toOptStr(r.local_file_id),
    genre: toStr(r.genre),
    totalPages: toNum(r.total_pages),
    currentPage: toNum(r.current_page),
    addedAt: toStr(r.added_at),
    addedOrder: toNum(r.added_order),
    finishedMonth: toOptNum(r.finished_month),
    coverUrl: toOptStr(r.cover_url),
    publishYear: toOptNum(r.publish_year),
    detailsJson: toOptStr(r.details),
    coverJson: toStr(r.cover, "{}"),
    updatedAt: toNum(r.updated_at),
    deletedAt: toOptNum(r.deleted_at),
  }));
  const sessions: SyncSession[] = sessionPage.map((r) => ({
    id: toStr(r.id),
    bookId: toStr(r.book_id),
    fromPage: toNum(r.from_page),
    toPage: toNum(r.to_page),
    pages: toNum(r.pages),
    minutes: toNum(r.minutes),
    createdAt: toNum(r.created_at),
    updatedAt: toNum(r.updated_at),
    deletedAt: toOptNum(r.deleted_at),
  }));

  const result: PullResult = {
    books,
    sessions,
    hasMoreBooks,
    hasMoreSessions,
    serverTime: Date.now(),
  };
  const res = NextResponse.json(result);
  applyRefreshedCookies(res, session);
  return res;
}
