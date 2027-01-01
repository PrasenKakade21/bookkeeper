/**
 * DELETE /api/books/[id] — permanently delete one book and all of its
 * reading sessions for the signed-in user only. Both deletes are scoped by
 * user_id, so one user can never remove another user's rows.
 */

import { NextResponse } from "next/server";
import { applyRefreshedCookies, getServerSession } from "@/lib/auth";
import { litebase } from "@/lib/litebase";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in to delete books." }, { status: 401 });
  }
  const { id } = await params;
  if (!id) {
    const res = NextResponse.json({ error: "Missing book id." }, { status: 400 });
    applyRefreshedCookies(res, session);
    return res;
  }
  const userId = session.user.id;

  // Sessions first (they reference the book), then the book itself, atomically.
  const batchRes = await litebase.batch([
    {
      sql: "DELETE FROM reading_sessions WHERE user_id = $1 AND book_id = $2",
      params: [userId, id],
    },
    {
      sql: "DELETE FROM books WHERE user_id = $1 AND id = $2 RETURNING id",
      params: [userId, id],
    },
  ]);

  const deletedRows = batchRes.results[1]?.rows ?? [];
  if (deletedRows.length === 0) {
    const res = NextResponse.json({ error: "Book not found." }, { status: 404 });
    applyRefreshedCookies(res, session);
    return res;
  }
  const res = NextResponse.json({ ok: true });
  applyRefreshedCookies(res, session);
  return res;
}
