import { NextResponse } from "next/server";
import { isLitebaseConfigured, litebase } from "@/lib/litebase";
import { mapLitebaseUser, setSessionCookies, toAuthErrorResponse } from "@/lib/auth";

export async function POST(req: Request) {
  if (!isLitebaseConfigured()) {
    return NextResponse.json({ error: "Authentication service is not configured." }, { status: 503 });
  }

  let body: { token?: unknown; refreshToken?: unknown };
  try {
    body = (await req.json()) as { token?: unknown; refreshToken?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  const refreshToken =
    typeof body.refreshToken === "string" && body.refreshToken.trim()
      ? body.refreshToken.trim()
      : null;

  if (!token) {
    return NextResponse.json({ error: "Missing OAuth token." }, { status: 400 });
  }

  try {
    const { user } = await litebase.auth.me(token);
    const res = NextResponse.json({ user: mapLitebaseUser(user) });
    setSessionCookies(res, { token, refreshToken });
    return res;
  } catch (err) {
    return toAuthErrorResponse(err, "Could not complete Google sign-in.", 401);
  }
}
