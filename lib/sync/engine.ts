/**
 * Client sync engine: push dirty rows, pull remote changes, apply LWW.
 *
 * Both directions are POST (so the service worker never serves a cached
 * "apis" response for sync traffic). High-water marks live in localStorage —
 * they are sync metadata, not the ledger. Marks only ever advance.
 */

import { authClient } from "@/lib/auth-client";
import {
  applyRemoteBook,
  applyRemoteSession,
  getLocalBookClocks,
  getLocalSessionClocks,
  listDirtyBooks,
  listDirtySessions,
} from "@/lib/db/repository";
import {
  SYNC_PAGE_LIMIT,
  type PullBody,
  type PullResult,
  type PushBody,
} from "./protocol";

const MARKS_KEY = "bookkeeper:sync:marks:v1";

export interface SyncMarks {
  lastPushedAt: number;
  lastPulledAt: number;
}

export function readMarks(): SyncMarks {
  try {
    const raw = window.localStorage.getItem(MARKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SyncMarks>;
      return {
        lastPushedAt:
          typeof parsed.lastPushedAt === "number" ? parsed.lastPushedAt : 0,
        lastPulledAt:
          typeof parsed.lastPulledAt === "number" ? parsed.lastPulledAt : 0,
      };
    }
  } catch {
    // Corrupt marks — start over; LWW makes a full re-sync safe.
  }
  return { lastPushedAt: 0, lastPulledAt: 0 };
}

function writeMarks(marks: SyncMarks): void {
  try {
    window.localStorage.setItem(MARKS_KEY, JSON.stringify(marks));
  } catch {
    // Marks are best-effort; the next sync retries the same window.
  }
}

/**
 * Forget sync position (account deleted or switched). The next sign-in
 * re-syncs from scratch so a new account never inherits the old one's
 * high-water marks and strands local rows.
 */
export function clearMarks(): void {
  try {
    window.localStorage.removeItem(MARKS_KEY);
  } catch {
    // Nothing to forget.
  }
}

export interface SyncOutcome {
  pushedBooks: number;
  pushedSessions: number;
  pulledBooks: number;
  pulledSessions: number;
  serverTime: number;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 401) {
    throw new Error("Your sign-in expired — sign in again and retry.");
  }
  if (!res.ok) {
    let detail = "";
    try {
      const err = (await res.json()) as { error?: string };
      if (typeof err.error === "string") detail = ` ${err.error}`;
    } catch {
      // Fall through with the status text.
    }
    throw new Error(`Sync failed (${res.status}).${detail}`);
  }
  return (await res.json()) as T;
}

export async function syncNow(): Promise<SyncOutcome> {
  const session = await authClient.getSession();
  if (!session.data) {
    throw new Error("Sign in to sync your library.");
  }

  const marks = readMarks();

  // 1. Push everything changed since the last successful push — skipped
  // entirely when nothing is dirty, saving a round-trip plus its
  // server-side auth and clock queries.
  const dirtyBooks = (await listDirtyBooks(marks.lastPushedAt)).slice(0, SYNC_PAGE_LIMIT);
  const dirtySessions = (await listDirtySessions(marks.lastPushedAt)).slice(
    0,
    SYNC_PAGE_LIMIT,
  );
  let pushTime = marks.lastPushedAt;
  if (dirtyBooks.length > 0 || dirtySessions.length > 0) {
    const pushBody: PushBody = { books: dirtyBooks, sessions: dirtySessions };
    const pushRes = await postJson<{ serverTime?: number }>("/api/push", pushBody);
    pushTime = typeof pushRes.serverTime === "number" ? pushRes.serverTime : Date.now();
  }

  // 2. Pull everything changed since the last successful pull.
  const pullBody: PullBody = { since: marks.lastPulledAt };
  const pulled = await postJson<PullResult>("/api/pull", pullBody);

  // 3. Apply last-write-wins against local clocks (books before sessions —
  //    sessions reference books and orphans are skipped).
  const bookClocks = await getLocalBookClocks();
  let appliedBooks = 0;
  for (const b of pulled.books) {
    const known = bookClocks.get(b.id);
    if (known == null || b.updatedAt > known) {
      await applyRemoteBook(b);
      appliedBooks += 1;
    }
  }
  const sessionClocks = await getLocalSessionClocks();
  let appliedSessions = 0;
  for (const s of pulled.sessions) {
    const known = sessionClocks.get(s.id);
    if (known == null || s.updatedAt > known) {
      await applyRemoteSession(s);
      appliedSessions += 1;
    }
  }

  // 4. Advance the marks (never regress — a stale response can't rewind us).
  writeMarks({
    lastPushedAt: Math.max(marks.lastPushedAt, pushTime),
    lastPulledAt: Math.max(marks.lastPulledAt, pulled.serverTime),
  });

  return {
    pushedBooks: dirtyBooks.length,
    pushedSessions: dirtySessions.length,
    pulledBooks: appliedBooks,
    pulledSessions: appliedSessions,
    serverTime: pulled.serverTime,
  };
}
