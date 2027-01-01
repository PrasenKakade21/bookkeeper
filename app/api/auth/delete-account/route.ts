import { NextResponse } from "next/server";
import { litebase } from "@/lib/litebase";
import {
  applyRefreshedCookies,
  clearSessionCookies,
  getServerSession,
  toAuthErrorResponse,
} from "@/lib/auth";

export async function POST(req: Request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  let body: { password?: unknown } = {};
  try {
    const text = await req.text();
    if (text.trim()) {
      body = JSON.parse(text) as { password?: unknown };
    }
  } catch {
    const res = NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
    applyRefreshedCookies(res, session);
    return res;
  }

  const password = typeof body.password === "string" ? body.password : "";
  if (session.user.provider === "email" || password.length > 0) {
    if (!password) {
      const res = NextResponse.json({ error: "Invalid password" }, { status: 400 });
      applyRefreshedCookies(res, session);
      return res;
    }
    try {
      await litebase.auth.login({ email: session.user.email, password });
    } catch {
      const res = NextResponse.json({ error: "Invalid password" }, { status: 400 });
      applyRefreshedCookies(res, session);
      return res;
    }
  }

  // Best-effort revoke all outstanding sessions in Valkey before deleting the user row.
  try {
    await litebase.auth.logout({ allSessions: true }, { userToken: session.token });
  } catch {
    // Continue with deletion even if token revocation fails.
  }

  try {
    await litebase.batch([
      { sql: "DELETE FROM reading_sessions WHERE user_id = $1", params: [session.user.id] },
      { sql: "DELETE FROM books WHERE user_id = $1", params: [session.user.id] },
      { sql: "DELETE FROM _auth_users WHERE id = $1", params: [session.user.id] },
    ]);
  } catch (err) {
    const res = toAuthErrorResponse(err, "Could not delete account.", 500);
    applyRefreshedCookies(res, session);
    return res;
  }

  const res = NextResponse.json({ ok: true });
  clearSessionCookies(res);
  return res;
}
