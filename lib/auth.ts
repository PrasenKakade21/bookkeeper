import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { LitebaseError, type AuthUser } from "litebase-js";
import { isLitebaseConfigured, litebase } from "@/lib/litebase";

export const TOKEN_COOKIE = "bk_lb_token";
export const REFRESH_COOKIE = "bk_lb_refresh";

const DEFAULT_TOKEN_MAX_AGE = 60 * 60 * 24; // 24 hours
const REFRESH_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  image: string | null;
  emailVerified: boolean;
  provider: string;
}

export interface RefreshedTokens {
  token: string;
  refreshToken?: string | null;
  expiresIn?: number;
}

export interface ServerSession {
  user: SessionUser;
  token: string;
  refreshed?: RefreshedTokens;
}

export function mapLitebaseUser(u: AuthUser): SessionUser {
  return {
    id: u.id,
    email: u.email,
    name: u.name || u.email.split("@")[0] || "",
    image: u.avatarUrl || null,
    emailVerified: Boolean(u.emailVerified),
    provider: u.provider || "email",
  };
}

function cookieBaseOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge,
  };
}

export function setSessionCookies(
  res: NextResponse,
  tokens: { token: string; refreshToken?: string | null; expiresIn?: number },
): void {
  const tokenMaxAge =
    typeof tokens.expiresIn === "number" && Number.isFinite(tokens.expiresIn) && tokens.expiresIn > 0
      ? Math.floor(tokens.expiresIn)
      : DEFAULT_TOKEN_MAX_AGE;

  res.cookies.set(TOKEN_COOKIE, tokens.token, cookieBaseOptions(tokenMaxAge));
  if (tokens.refreshToken) {
    res.cookies.set(REFRESH_COOKIE, tokens.refreshToken, cookieBaseOptions(REFRESH_MAX_AGE));
  }
}

export function clearSessionCookies(res: NextResponse): void {
  res.cookies.set(TOKEN_COOKIE, "", cookieBaseOptions(0));
  res.cookies.set(REFRESH_COOKIE, "", cookieBaseOptions(0));
}

export function applyRefreshedCookies(res: NextResponse, session: ServerSession | null): void {
  if (session?.refreshed) {
    setSessionCookies(res, session.refreshed);
  }
}

export async function getSessionCookieTokens(): Promise<{
  token: string | null;
  refreshToken: string | null;
}> {
  const store = await cookies();
  return {
    token: store.get(TOKEN_COOKIE)?.value ?? null,
    refreshToken: store.get(REFRESH_COOKIE)?.value ?? null,
  };
}

/**
 * Resolve the current authenticated user from `bk_lb_token` / `bk_lb_refresh`.
 * Transparently rotates the refresh token if the access JWT is missing or 401.
 * Callers must pass the returned `session` to `applyRefreshedCookies(res, session)`
 * so rotated cookies are persisted on the response.
 */
export async function getServerSession(): Promise<ServerSession | null> {
  if (!isLitebaseConfigured()) return null;

  const { token, refreshToken } = await getSessionCookieTokens();

  if (token) {
    try {
      const { user } = await litebase.auth.me(token);
      return {
        user: mapLitebaseUser(user),
        token,
      };
    } catch (err) {
      // Only attempt refresh when the token is rejected/expired or user lookup failed.
      const isAuthFailure =
        err instanceof LitebaseError && (err.status === 401 || err.status === 403);
      if (!isAuthFailure && !refreshToken) {
        return null;
      }
    }
  }

  if (refreshToken) {
    try {
      const session = await litebase.auth.refresh(refreshToken);
      return {
        user: mapLitebaseUser(session.user),
        token: session.token,
        refreshed: {
          token: session.token,
          refreshToken: session.refreshToken ?? null,
          expiresIn: session.expiresIn,
        },
      };
    } catch {
      return null;
    }
  }

  return null;
}

export function toAuthErrorResponse(
  err: unknown,
  fallbackMessage: string,
  fallbackStatus = 500,
): NextResponse {
  if (err instanceof LitebaseError) {
    const status = err.status >= 400 && err.status < 600 ? err.status : fallbackStatus;
    return NextResponse.json({ error: err.message || fallbackMessage }, { status });
  }
  const message = err instanceof Error && err.message ? err.message : fallbackMessage;
  return NextResponse.json({ error: message }, { status: fallbackStatus });
}
