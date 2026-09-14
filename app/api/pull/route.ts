/**
 * POST /api/pull — rows changed since the client's high-water mark.
 * Body: { since: number }. LWW is applied client-side against local clocks.
 */

import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, asc, gt } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/server";
import { serverBooks, serverSessions } from "@/lib/db/ledger-schema";
import { eq } from "drizzle-orm";
import {
  SYNC_PAGE_LIMIT,
  type PullBody,
  type PullResult,
  type SyncBook,
  type SyncSession,
} from "@/lib/sync/protocol";

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to sync." }, { status: 401 });
  }
  const userId = session.user.id;

  let since = 0;
  try {
    const body = (await req.json()) as Partial<PullBody>;
    if (typeof body.since === "number" && Number.isFinite(body.since) && body.since >= 0) {
      since = body.since;
    }
  } catch {
    since = 0;
  }

  const bookRows = await db
    .select()
    .from(serverBooks)
    .where(and(eq(serverBooks.userId, userId), gt(serverBooks.updatedAt, since)))
    .orderBy(asc(serverBooks.updatedAt))
    .limit(SYNC_PAGE_LIMIT);
  const sessionRows = await db
    .select()
    .from(serverSessions)
    .where(and(eq(serverSessions.userId, userId), gt(serverSessions.updatedAt, since)))
    .orderBy(asc(serverSessions.updatedAt))
    .limit(SYNC_PAGE_LIMIT);

  const books: SyncBook[] = bookRows.map((r) => ({
    id: r.id,
    title: r.title,
    author: r.author,
    status: r.status,
    ownership: r.ownership,
    loanName: r.loanName,
    loanDate: r.loanDate,
    loanReturnBy: r.loanReturnBy,
    kind: r.kind,
    localFileId: r.localFileId,
    genre: r.genre,
    totalPages: r.totalPages,
    currentPage: r.currentPage,
    addedAt: r.addedAt,
    addedOrder: r.addedOrder,
    finishedMonth: r.finishedMonth,
    coverUrl: r.coverUrl,
    publishYear: r.publishYear,
    detailsJson: r.details,
    coverJson: r.cover,
    updatedAt: r.updatedAt,
    deletedAt: r.deletedAt,
  }));
  const sessions: SyncSession[] = sessionRows.map((r) => ({
    id: r.id,
    bookId: r.bookId,
    fromPage: r.fromPage,
    toPage: r.toPage,
    pages: r.pages,
    minutes: r.minutes,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    deletedAt: r.deletedAt,
  }));

  const result: PullResult = { books, sessions, serverTime: Date.now() };
  return NextResponse.json(result);
}
