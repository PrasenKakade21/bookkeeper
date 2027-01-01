import { NextResponse } from "next/server";
import { isLitebaseConfigured, litebase } from "@/lib/litebase";
import { mapLitebaseUser, setSessionCookies, toAuthErrorResponse } from "@/lib/auth";

export async function POST(req: Request) {
  if (!isLitebaseConfigured()) {
    return NextResponse.json({ error: "Authentication service is not configured." }, { status: 503 });
  }

  let body: { name?: unknown; email?: unknown; password?: unknown };
  try {
    body = (await req.json()) as { name?: unknown; email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
  }

  try {
    const result = await litebase.auth.signUp({ email, password, name });
    const user = mapLitebaseUser(result.user);
    if (!result.token) {
      return NextResponse.json({
        user,
        emailConfirmationRequired: Boolean(result.emailConfirmationRequired),
      });
    }
    const res = NextResponse.json({ user });
    setSessionCookies(res, {
      token: result.token,
      refreshToken: result.refreshToken ?? null,
      expiresIn: result.expiresIn,
    });
    return res;
  } catch (err) {
    return toAuthErrorResponse(err, "Could not create account.", 400);
  }
}
