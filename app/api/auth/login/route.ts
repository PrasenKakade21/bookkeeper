import { NextResponse } from "next/server";
import { isLitebaseConfigured, litebase } from "@/lib/litebase";
import { mapLitebaseUser, setSessionCookies, toAuthErrorResponse } from "@/lib/auth";

export async function POST(req: Request) {
  if (!isLitebaseConfigured()) {
    return NextResponse.json({ error: "Authentication service is not configured." }, { status: 503 });
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = (await req.json()) as { email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
  }

  try {
    const session = await litebase.auth.login({ email, password });
    const res = NextResponse.json({ user: mapLitebaseUser(session.user) });
    setSessionCookies(res, {
      token: session.token,
      refreshToken: session.refreshToken ?? null,
      expiresIn: session.expiresIn,
    });
    return res;
  } catch (err) {
    return toAuthErrorResponse(err, "Sign-in failed.", 401);
  }
}
