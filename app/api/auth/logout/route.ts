import { NextResponse } from "next/server";
import { isLitebaseConfigured, litebase } from "@/lib/litebase";
import { clearSessionCookies, getSessionCookieTokens } from "@/lib/auth";

export async function POST() {
  const { token, refreshToken } = await getSessionCookieTokens();

  if (isLitebaseConfigured() && (token || refreshToken)) {
    try {
      await litebase.auth.logout(
        { refreshToken: refreshToken || undefined },
        { userToken: token || undefined },
      );
    } catch {
      // Best-effort server revocation; always clear browser cookies.
    }
  }

  const res = NextResponse.json({ ok: true });
  clearSessionCookies(res);
  return res;
}
