/**
 * DELETE /api/books/[id] — permanently delete one book and all of its
 * reading sessions for the signed-in user only. Both deletes are scoped by
 * user_id, so one user can never remove another user's rows.
 */

import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/server";
import { serverBooks, serverSessions } from "@/lib/db/ledger-schema";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to delete books." }, { status: 401 });
  }
  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "Missing book id." }, { status: 400 });
  }
  const userId = session.user.id;

  // Sessions first (they reference the book), then the book itself.
  await db
    .delete(serverSessions)
    .where(and(eq(serverSessions.userId, userId), eq(serverSessions.bookId, id)));
  const deleted = await db
    .delete(serverBooks)
    .where(and(eq(serverBooks.userId, userId), eq(serverBooks.id, id)))
    .returning({ id: serverBooks.id });

  if (deleted.length === 0) {
    return NextResponse.json({ error: "Book not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
