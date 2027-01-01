import { NextResponse } from "next/server";
import { isLitebaseConfigured, litebase, LITEBASE_PROJECT_SLUG } from "@/lib/litebase";

export async function GET(req: Request) {
  const reqUrl = new URL(req.url);
  const rawNext = reqUrl.searchParams.get("next");
  const next = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/home";
  const origin = reqUrl.origin;

  if (!isLitebaseConfigured() || !LITEBASE_PROJECT_SLUG) {
    const loginUrl = new URL("/login", origin);
    loginUrl.searchParams.set("error", "Google sign-in is not configured.");
    return NextResponse.redirect(loginUrl);
  }

  const callbackUrl = `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
  const startUrl = litebase.auth.oauthUrl("google", LITEBASE_PROJECT_SLUG, callbackUrl);
  return NextResponse.redirect(startUrl);
}
