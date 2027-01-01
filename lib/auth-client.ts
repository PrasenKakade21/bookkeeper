"use client";

/**
 * Browser auth client backed by our Next.js /api/auth/* routes (Litebase Auth
 * with HttpOnly session cookies).
 *
 * Maintains a lightweight module-level session store so login, signup, logout,
 * profile updates, and account deletion immediately update every mounted
 * `useSession()` hook and deduplicate initial `/api/auth/session` fetches.
 */

import { useCallback, useEffect, useSyncExternalStore } from "react";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  image: string | null;
  emailVerified?: boolean;
  provider?: string;
}

export interface SessionData {
  user: SessionUser;
}

export interface AuthError {
  message: string;
  status?: number;
}

export interface AuthResult<T> {
  data: T | null;
  error: AuthError | null;
}

interface StoreSnapshot {
  data: SessionData | null;
  isPending: boolean;
}

const SERVER_SNAPSHOT: StoreSnapshot = { data: null, isPending: true };
let snapshot: StoreSnapshot = { data: null, isPending: true };
let initialized = false;
let inFlight: Promise<AuthResult<SessionData>> | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((fn) => fn());
}

function setSessionUser(user: SessionUser | null): void {
  initialized = true;
  snapshot = {
    data: user ? { user } : null,
    isPending: false,
  };
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): StoreSnapshot {
  return snapshot;
}

function getServerSnapshot(): StoreSnapshot {
  return SERVER_SNAPSHOT;
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown; message?: unknown };
    if (typeof body.error === "string" && body.error.trim()) return body.error;
    if (typeof body.message === "string" && body.message.trim()) return body.message;
  } catch {
    // Non-JSON error body; fall through to fallback.
  }
  return fallback;
}

async function getSession(opts?: { force?: boolean }): Promise<AuthResult<SessionData>> {
  if (inFlight && !opts?.force) return inFlight;

  const run: Promise<AuthResult<SessionData>> = (async (): Promise<AuthResult<SessionData>> => {
    try {
      const res = await fetch("/api/auth/session", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) {
        const message = await readErrorMessage(res, "Could not check session.");
        setSessionUser(null);
        return { data: null, error: { message, status: res.status } };
      }
      const body = (await res.json()) as { user?: SessionUser | null };
      const user = body.user ?? null;
      setSessionUser(user);
      return { data: user ? { user } : null, error: null };
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not check session.";
      setSessionUser(null);
      return { data: null, error: { message } };
    }
  })();

  inFlight = run;
  void run.finally(() => {
    if (inFlight === run) inFlight = null;
  });
  return run;
}

export function useSession(): {
  data: SessionData | null;
  isPending: boolean;
  refetch: (opts?: unknown) => Promise<void>;
} {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    if (!initialized) {
      void getSession();
    }
  }, []);

  const refetch = useCallback(async (_opts?: unknown) => {
    void _opts;
    await getSession({ force: true });
  }, []);

  return {
    data: state.data,
    isPending: state.isPending,
    refetch,
  };
}

export const signIn = {
  async email(input: {
    email: string;
    password: string;
  }): Promise<AuthResult<SessionData>> {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const message = await readErrorMessage(res, "Could not sign you in.");
        return { data: null, error: { message, status: res.status } };
      }
      const body = (await res.json()) as { user: SessionUser };
      setSessionUser(body.user);
      return { data: { user: body.user }, error: null };
    } catch (e) {
      return {
        data: null,
        error: { message: e instanceof Error ? e.message : "Could not sign you in." },
      };
    }
  },

  async social(input: {
    provider: "google";
    callbackURL?: string;
  }): Promise<AuthResult<null>> {
    if (input.provider !== "google") {
      return { data: null, error: { message: `Unsupported provider: ${input.provider}` } };
    }
    const next = input.callbackURL ?? "/";
    if (typeof window !== "undefined") {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- API route 302-redirects to external Google OAuth
      window.location.assign(`/api/auth/oauth/google?next=${encodeURIComponent(next)}`);
    }
    return { data: null, error: null };
  },
};

export const signUp = {
  async email(input: {
    name?: string;
    email: string;
    password: string;
  }): Promise<AuthResult<SessionData>> {
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const message = await readErrorMessage(res, "Could not create your account.");
        return { data: null, error: { message, status: res.status } };
      }
      const body = (await res.json()) as { user: SessionUser };
      setSessionUser(body.user);
      return { data: { user: body.user }, error: null };
    } catch (e) {
      return {
        data: null,
        error: { message: e instanceof Error ? e.message : "Could not create your account." },
      };
    }
  },
};

export async function signOut(): Promise<AuthResult<{ ok: true }>> {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });
  } catch {
    // Even if the network call fails, clear client session state.
  }
  setSessionUser(null);
  return { data: { ok: true }, error: null };
}

export async function updateUser(input: {
  name: string;
}): Promise<AuthResult<SessionData>> {
  try {
    const res = await fetch("/api/auth/user", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const message = await readErrorMessage(res, "Could not update your profile.");
      return { data: null, error: { message, status: res.status } };
    }
    const body = (await res.json()) as { user: SessionUser };
    setSessionUser(body.user);
    return { data: { user: body.user }, error: null };
  } catch (e) {
    return {
      data: null,
      error: { message: e instanceof Error ? e.message : "Could not update your profile." },
    };
  }
}

export async function deleteUser(input?: {
  password?: string;
}): Promise<AuthResult<{ ok: true }>> {
  try {
    const res = await fetch("/api/auth/delete-account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ password: input?.password }),
    });
    if (!res.ok) {
      const message = await readErrorMessage(res, "Account deletion failed.");
      return { data: null, error: { message, status: res.status } };
    }
    setSessionUser(null);
    return { data: { ok: true }, error: null };
  } catch (e) {
    return {
      data: null,
      error: { message: e instanceof Error ? e.message : "Account deletion failed." },
    };
  }
}

export const authClient = {
  getSession,
  useSession,
  signIn,
  signUp,
  signOut,
  updateUser,
  deleteUser,
};
