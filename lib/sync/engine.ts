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
  type SyncBook,
  type SyncCursor,
  type SyncSession,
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

  // 1. Push everything changed since the last successful push in chunks of
  // SYNC_PAGE_LIMIT (all books before sessions so parents exist). Track the
  // max *client* updatedAt actually pushed so clock skew behind the server
  // never hides subsequent local edits. Skipped when nothing is dirty.
  const dirtyBooks = await listDirtyBooks(marks.lastPushedAt);
  const dirtySessions = await listDirtySessions(marks.lastPushedAt);
  let maxPushedAt = marks.lastPushedAt;

  if (dirtyBooks.length > 0 || dirtySessions.length > 0) {
    if (
      dirtyBooks.length <= SYNC_PAGE_LIMIT &&
      dirtySessions.length <= SYNC_PAGE_LIMIT
    ) {
      const pushBody: PushBody = { books: dirtyBooks, sessions: dirtySessions };
      await postJson<{ serverTime?: number }>("/api/push", pushBody);
      for (const b of dirtyBooks) {
        if (b.updatedAt > maxPushedAt) maxPushedAt = b.updatedAt;
      }
      for (const s of dirtySessions) {
        if (s.updatedAt > maxPushedAt) maxPushedAt = s.updatedAt;
      }
    } else {
      for (let i = 0; i < dirtyBooks.length; i += SYNC_PAGE_LIMIT) {
        const chunk = dirtyBooks.slice(i, i + SYNC_PAGE_LIMIT);
        const pushBody: PushBody = { books: chunk, sessions: [] };
        await postJson<{ serverTime?: number }>("/api/push", pushBody);
        for (const b of chunk) {
          if (b.updatedAt > maxPushedAt) maxPushedAt = b.updatedAt;
        }
      }
      for (let i = 0; i < dirtySessions.length; i += SYNC_PAGE_LIMIT) {
        const chunk = dirtySessions.slice(i, i + SYNC_PAGE_LIMIT);
        const pushBody: PushBody = { books: [], sessions: chunk };
        await postJson<{ serverTime?: number }>("/api/push", pushBody);
        for (const s of chunk) {
          if (s.updatedAt > maxPushedAt) maxPushedAt = s.updatedAt;
        }
      }
    }
  }

  // 2. Pull everything changed since the last successful pull, paginating
  // until both books and sessions are drained.
  const pulledBooks: SyncBook[] = [];
  const pulledSessions: SyncSession[] = [];
  let booksCursor: SyncCursor | undefined;
  let sessionsCursor: SyncCursor | undefined;
  let fetchBooks = true;
  let fetchSessions = true;
  let finalServerTime = marks.lastPulledAt;

  while (fetchBooks || fetchSessions) {
    const pullBody: PullBody = {
      since: marks.lastPulledAt,
      includeBooks: fetchBooks,
      includeSessions: fetchSessions,
      ...(booksCursor ? { booksCursor } : {}),
      ...(sessionsCursor ? { sessionsCursor } : {}),
    };
    const page = await postJson<PullResult>("/api/pull", pullBody);
    if (typeof page.serverTime === "number" && page.serverTime > finalServerTime) {
      finalServerTime = page.serverTime;
    }

    if (fetchBooks) {
      pulledBooks.push(...page.books);
      if (page.hasMoreBooks && page.books.length > 0) {
        const last = page.books[page.books.length - 1];
        booksCursor = { updatedAt: last.updatedAt, id: last.id };
      } else {
        fetchBooks = false;
      }
    }

    if (fetchSessions) {
      pulledSessions.push(...page.sessions);
      if (page.hasMoreSessions && page.sessions.length > 0) {
        const last = page.sessions[page.sessions.length - 1];
        sessionsCursor = { updatedAt: last.updatedAt, id: last.id };
      } else {
        fetchSessions = false;
      }
    }
  }

  // 3. Apply last-write-wins against local clocks (all books before sessions —
  //    sessions reference books and orphans are skipped).
  const bookClocks = await getLocalBookClocks();
  let appliedBooks = 0;
  for (const b of pulledBooks) {
    const known = bookClocks.get(b.id);
    if (known == null || b.updatedAt > known) {
      await applyRemoteBook(b);
      bookClocks.set(b.id, b.updatedAt);
      appliedBooks += 1;
    }
  }
  const sessionClocks = await getLocalSessionClocks();
  let appliedSessions = 0;
  for (const s of pulledSessions) {
    const known = sessionClocks.get(s.id);
    if (known == null || s.updatedAt > known) {
      await applyRemoteSession(s);
      sessionClocks.set(s.id, s.updatedAt);
      appliedSessions += 1;
    }
  }

  // 4. Advance the marks only after all pages succeed (never regress).
  writeMarks({
    lastPushedAt: Math.max(marks.lastPushedAt, maxPushedAt),
    lastPulledAt: Math.max(marks.lastPulledAt, finalServerTime),
  });

  return {
    pushedBooks: dirtyBooks.length,
    pushedSessions: dirtySessions.length,
    pulledBooks: appliedBooks,
    pulledSessions: appliedSessions,
    serverTime: finalServerTime,
  };
}
