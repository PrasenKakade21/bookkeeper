/**
 * POST /api/push — upsert the client's dirty rows with last-write-wins.
 * Body: { books: SyncBook[], sessions: SyncSession[] }.
 * A row wins only when its updatedAt is strictly newer than the stored one.
 */

import { NextResponse } from "next/server";
import type { BatchStatement } from "litebase-js";
import { applyRefreshedCookies, getServerSession } from "@/lib/auth";
import { litebase } from "@/lib/litebase";
import {
  SYNC_PAGE_LIMIT,
  type PushBody,
  type SyncBook,
  type SyncSession,
} from "@/lib/sync/protocol";

const LITEBASE_BATCH_LIMIT = 100;

const BOOK_UPSERT_SQL = `INSERT INTO books (
  id, user_id, title, author, status, ownership,
  loan_name, loan_date, loan_return_by, kind, local_file_id,
  genre, total_pages, current_page, added_at, added_order,
  finished_month, cover_url, publish_year, details, cover,
  updated_at, deleted_at
) VALUES (
  $1, $2, $3, $4, $5, $6,
  $7, $8, $9, $10, $11,
  $12, $13, $14, $15, $16,
  $17, $18, $19, $20, $21,
  $22, $23
)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  author = EXCLUDED.author,
  status = EXCLUDED.status,
  ownership = EXCLUDED.ownership,
  loan_name = EXCLUDED.loan_name,
  loan_date = EXCLUDED.loan_date,
  loan_return_by = EXCLUDED.loan_return_by,
  kind = EXCLUDED.kind,
  local_file_id = EXCLUDED.local_file_id,
  genre = EXCLUDED.genre,
  total_pages = EXCLUDED.total_pages,
  current_page = EXCLUDED.current_page,
  added_at = EXCLUDED.added_at,
  added_order = EXCLUDED.added_order,
  finished_month = EXCLUDED.finished_month,
  cover_url = EXCLUDED.cover_url,
  publish_year = EXCLUDED.publish_year,
  details = EXCLUDED.details,
  cover = EXCLUDED.cover,
  updated_at = EXCLUDED.updated_at,
  deleted_at = EXCLUDED.deleted_at
WHERE books.user_id = $2`;

const SESSION_UPSERT_SQL = `INSERT INTO reading_sessions (
  id, user_id, book_id, from_page, to_page,
  pages, minutes, created_at, updated_at, deleted_at
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
ON CONFLICT (id) DO UPDATE SET
  book_id = EXCLUDED.book_id,
  from_page = EXCLUDED.from_page,
  to_page = EXCLUDED.to_page,
  pages = EXCLUDED.pages,
  minutes = EXCLUDED.minutes,
  created_at = EXCLUDED.created_at,
  updated_at = EXCLUDED.updated_at,
  deleted_at = EXCLUDED.deleted_at
WHERE reading_sessions.user_id = $2`;

function isBook(b: unknown): b is SyncBook {
  if (typeof b !== "object" || b === null) return false;
  const v = b as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    v.id.length > 0 &&
    typeof v.title === "string" &&
    typeof v.updatedAt === "number" &&
    Number.isFinite(v.updatedAt)
  );
}

function isSession(s: unknown): s is SyncSession {
  if (typeof s !== "object" || s === null) return false;
  const v = s as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    v.id.length > 0 &&
    typeof v.bookId === "string" &&
    typeof v.updatedAt === "number" &&
    Number.isFinite(v.updatedAt)
  );
}

function num(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function str(v: unknown, fallback: string): string {
  return typeof v === "string" ? v : fallback;
}

function optNum(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function optStr(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

async function runBatches(statements: BatchStatement[]): Promise<void> {
  for (let i = 0; i < statements.length; i += LITEBASE_BATCH_LIMIT) {
    await litebase.batch(statements.slice(i, i + LITEBASE_BATCH_LIMIT));
  }
}

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in to sync." }, { status: 401 });
  }
  const userId = session.user.id;

  let body: PushBody;
  try {
    body = (await req.json()) as PushBody;
  } catch {
    const res = NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
    applyRefreshedCookies(res, session);
    return res;
  }
  const books = Array.isArray(body.books) ? body.books.filter(isBook) : [];
  const sessions = Array.isArray(body.sessions) ? body.sessions.filter(isSession) : [];
  if (books.length > SYNC_PAGE_LIMIT || sessions.length > SYNC_PAGE_LIMIT) {
    const res = NextResponse.json(
      { error: "Payload too large; sync in smaller steps." },
      { status: 413 },
    );
    applyRefreshedCookies(res, session);
    return res;
  }

  // Books first (sessions reference them). One SELECT per table for ownership
  // and clocks, then batched upserts (<= 100 statements per Litebase batch).
  try {
    if (books.length > 0) {
      const ids = [...new Set(books.map((b) => b.id))];
      const existingRes = await litebase.sql<{
        id: string;
        user_id: string;
        updated_at: number | string;
      }>("SELECT id, user_id, updated_at FROM books WHERE id = ANY($1)", [ids]);
      const existingById = new Map(
        existingRes.rows.map((r) => [
          String(r.id),
          { userId: String(r.user_id), updatedAt: Number(r.updated_at) },
        ]),
      );

      const bookStatements: BatchStatement[] = [];
      for (const b of books) {
        const known = existingById.get(b.id);
        if (known && (known.userId !== userId || b.updatedAt <= known.updatedAt)) {
          continue;
        }
        const updatedAt = num(b.updatedAt, Date.now());
        existingById.set(b.id, { userId, updatedAt });
        const kind = b.kind === "ebook" ? "ebook" : "physical";
        bookStatements.push({
          sql: BOOK_UPSERT_SQL,
          params: [
            b.id,
            userId,
            str(b.title, ""),
            str(b.author, ""),
            str(b.status, "want-to-read"),
            optStr(b.ownership),
            optStr(b.loanName),
            optNum(b.loanDate),
            optNum(b.loanReturnBy),
            kind,
            kind === "ebook" ? optStr(b.localFileId) : null,
            str(b.genre, ""),
            num(b.totalPages, 0),
            num(b.currentPage, 0),
            str(b.addedAt, ""),
            num(b.addedOrder, 0),
            optNum(b.finishedMonth),
            optStr(b.coverUrl),
            optNum(b.publishYear),
            optStr(b.detailsJson),
            str(b.coverJson, "{}"),
            updatedAt,
            optNum(b.deletedAt),
          ],
        });
      }
      if (bookStatements.length > 0) {
        await runBatches(bookStatements);
      }
    }

    if (sessions.length > 0) {
      const ids = [...new Set(sessions.map((s) => s.id))];
      const existingRes = await litebase.sql<{
        id: string;
        user_id: string;
        updated_at: number | string;
      }>("SELECT id, user_id, updated_at FROM reading_sessions WHERE id = ANY($1)", [ids]);
      const existingById = new Map(
        existingRes.rows.map((r) => [
          String(r.id),
          { userId: String(r.user_id), updatedAt: Number(r.updated_at) },
        ]),
      );

      // One existence check for all parent books instead of one SELECT per
      // session (books push first, so orphans are rare but still skipped).
      const parentIds = [...new Set(sessions.map((s) => s.bookId))];
      const parentsRes = await litebase.sql<{ id: string }>(
        "SELECT id FROM books WHERE user_id = $1 AND id = ANY($2)",
        [userId, parentIds],
      );
      const parentSet = new Set(parentsRes.rows.map((r) => String(r.id)));

      const sessionStatements: BatchStatement[] = [];
      for (const s of sessions) {
        const known = existingById.get(s.id);
        if (known && (known.userId !== userId || s.updatedAt <= known.updatedAt)) {
          continue;
        }
        if (!parentSet.has(s.bookId)) continue;
        const updatedAt = num(s.updatedAt, Date.now());
        existingById.set(s.id, { userId, updatedAt });
        sessionStatements.push({
          sql: SESSION_UPSERT_SQL,
          params: [
            s.id,
            userId,
            s.bookId,
            num(s.fromPage, 0),
            num(s.toPage, 0),
            num(s.pages, 0),
            num(s.minutes, 0),
            num(s.createdAt, Date.now()),
            updatedAt,
            optNum(s.deletedAt),
          ],
        });
      }
      if (sessionStatements.length > 0) {
        await runBatches(sessionStatements);
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const code =
      typeof e === "object" && e !== null && "code" in e ? String((e as { code?: unknown }).code) : "";
    if (/42P01|42703|does not exist/i.test(`${code} ${msg}`)) {
      const res = NextResponse.json(
        {
          error:
            "Server database is missing a table or column — run litebase/migrations/0001_ledger.sql on Litebase, then retry. Details: " +
            msg,
        },
        { status: 500 },
      );
      applyRefreshedCookies(res, session);
      return res;
    }
    throw e;
  }

  const res = NextResponse.json({ ok: true, serverTime: Date.now() });
  applyRefreshedCookies(res, session);
  return res;
}
