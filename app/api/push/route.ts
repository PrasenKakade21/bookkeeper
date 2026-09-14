/**
 * POST /api/push — upsert the client's dirty rows with last-write-wins.
 * Body: { books: SyncBook[], sessions: SyncSession[] }.
 * A row wins only when its updatedAt is strictly newer than the stored one.
 */

import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/server";
import { serverBooks, serverSessions } from "@/lib/db/ledger-schema";
import {
  SYNC_PAGE_LIMIT,
  type PushBody,
  type SyncBook,
  type SyncSession,
} from "@/lib/sync/protocol";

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

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to sync." }, { status: 401 });
  }
  const userId = session.user.id;

  let body: PushBody;
  try {
    body = (await req.json()) as PushBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const books = Array.isArray(body.books) ? body.books.filter(isBook) : [];
  const sessions = Array.isArray(body.sessions) ? body.sessions.filter(isSession) : [];
  if (books.length > SYNC_PAGE_LIMIT || sessions.length > SYNC_PAGE_LIMIT) {
    return NextResponse.json({ error: "Payload too large; sync in smaller steps." }, { status: 413 });
  }

  // Books first (sessions reference them). One SELECT per table for clocks,
  // then blind writes for the winners — the ledger is tiny.
  // Turso does not auto-migrate: if a column is missing there, fail with an
  // actionable message instead of an opaque 500 (see ledger-schema.ts).
  try {
  if (books.length > 0) {
    const ids = [...new Set(books.map((b) => b.id))];
    const existing = await db
      .select({ id: serverBooks.id, updatedAt: serverBooks.updatedAt })
      .from(serverBooks)
      .where(and(eq(serverBooks.userId, userId), inArray(serverBooks.id, ids)));
    const clocks = new Map(existing.map((r) => [r.id, r.updatedAt]));
    for (const b of books) {
      const known = clocks.get(b.id);
      if (known != null && b.updatedAt <= known) continue;
      await db
        .insert(serverBooks)
        .values({
          id: b.id,
          userId,
          title: str(b.title, ""),
          author: str(b.author, ""),
          status: str(b.status, "want-to-read"),
          ownership: optStr(b.ownership),
          loanName: optStr(b.loanName),
          loanDate: optNum(b.loanDate),
          loanReturnBy: optNum(b.loanReturnBy),
          kind: b.kind === "ebook" ? "ebook" : "physical",
          localFileId: b.kind === "ebook" ? optStr(b.localFileId) : null,
          genre: str(b.genre, ""),
          totalPages: num(b.totalPages, 0),
          currentPage: num(b.currentPage, 0),
          addedAt: str(b.addedAt, ""),
          addedOrder: num(b.addedOrder, 0),
          finishedMonth: optNum(b.finishedMonth),
          coverUrl: optStr(b.coverUrl),
          publishYear: optNum(b.publishYear),
          details: optStr(b.detailsJson),
          cover: str(b.coverJson, "{}"),
          updatedAt: num(b.updatedAt, Date.now()),
          deletedAt: optNum(b.deletedAt),
        })
        .onConflictDoUpdate({
          target: serverBooks.id,
          set: {
            title: str(b.title, ""),
            author: str(b.author, ""),
            status: str(b.status, "want-to-read"),
            ownership: optStr(b.ownership),
            loanName: optStr(b.loanName),
            loanDate: optNum(b.loanDate),
            loanReturnBy: optNum(b.loanReturnBy),
            kind: b.kind === "ebook" ? "ebook" : "physical",
            localFileId: b.kind === "ebook" ? optStr(b.localFileId) : null,
            genre: str(b.genre, ""),
            totalPages: num(b.totalPages, 0),
            currentPage: num(b.currentPage, 0),
            addedAt: str(b.addedAt, ""),
            addedOrder: num(b.addedOrder, 0),
            finishedMonth: optNum(b.finishedMonth),
            coverUrl: optStr(b.coverUrl),
            publishYear: optNum(b.publishYear),
            details: optStr(b.detailsJson),
            cover: str(b.coverJson, "{}"),
            updatedAt: num(b.updatedAt, Date.now()),
            deletedAt: optNum(b.deletedAt),
          },
        });
    }
  }

  if (sessions.length > 0) {
    const ids = [...new Set(sessions.map((s) => s.id))];
    const existing = await db
      .select({ id: serverSessions.id, updatedAt: serverSessions.updatedAt })
      .from(serverSessions)
      .where(and(eq(serverSessions.userId, userId), inArray(serverSessions.id, ids)));
    const clocks = new Map(existing.map((r) => [r.id, r.updatedAt]));
    // One existence check for all parent books instead of one SELECT per
    // session (books push first, so orphans are rare but still skipped —
    // the next pull returns the tombstone-free truth anyway).
    const parentIds = [...new Set(sessions.map((s) => s.bookId))];
    const parents = await db
      .select({ id: serverBooks.id })
      .from(serverBooks)
      .where(and(eq(serverBooks.userId, userId), inArray(serverBooks.id, parentIds)));
    const parentSet = new Set(parents.map((r) => r.id));
    for (const s of sessions) {
      const known = clocks.get(s.id);
      if (known != null && s.updatedAt <= known) continue;
      if (!parentSet.has(s.bookId)) continue;
      await db
        .insert(serverSessions)
        .values({
          id: s.id,
          userId,
          bookId: s.bookId,
          fromPage: num(s.fromPage, 0),
          toPage: num(s.toPage, 0),
          pages: num(s.pages, 0),
          minutes: num(s.minutes, 0),
          createdAt: num(s.createdAt, Date.now()),
          updatedAt: num(s.updatedAt, Date.now()),
          deletedAt: optNum(s.deletedAt),
        })
        .onConflictDoUpdate({
          target: serverSessions.id,
          set: {
            bookId: s.bookId,
            fromPage: num(s.fromPage, 0),
            toPage: num(s.toPage, 0),
            pages: num(s.pages, 0),
            minutes: num(s.minutes, 0),
            createdAt: num(s.createdAt, Date.now()),
            updatedAt: num(s.updatedAt, Date.now()),
            deletedAt: optNum(s.deletedAt),
          },
        });
    }
  }

  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/no such column|has no column/i.test(msg)) {
      return NextResponse.json(
        {
          error:
            "Server database is missing a column — run the pending ALTER TABLE migrations on Turso, then retry. Details: " +
            msg,
        },
        { status: 500 },
      );
    }
    throw e;
  }

  return NextResponse.json({ ok: true, serverTime: Date.now() });
}
