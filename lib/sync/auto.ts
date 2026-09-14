/**
 * Automatic sync scheduler: open / focus / reconnect triggers.
 *
 * Finished books and sessions only — the live `active_session` row stays
 * local-only by design (see the sync protocol). Manual Sync/Backup buttons
 * route through the same in-flight guard so auto and manual runs can never
 * overlap. Failures are recorded silently; the next trigger retries.
 */

import { authClient } from "@/lib/auth-client";
import { syncNow, type SyncOutcome } from "./engine";

/** Minimum gap between automatic attempts (manual runs always go through). */
const AUTO_SYNC_COOLDOWN_MS = 60_000;

const STATUS_KEY = "bookkeeper:sync:status:v1";

export interface SyncStatus {
  lastAttemptAt: number;
  lastError: string | null;
}

/** Last auto/manual attempt — SSR-safe (falls back to never-attempted). */
export function readSyncStatus(): SyncStatus {
  try {
    if (typeof window === "undefined") return { lastAttemptAt: 0, lastError: null };
    const raw = window.localStorage.getItem(STATUS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SyncStatus>;
      return {
        lastAttemptAt:
          typeof parsed.lastAttemptAt === "number" ? parsed.lastAttemptAt : 0,
        lastError: typeof parsed.lastError === "string" ? parsed.lastError : null,
      };
    }
  } catch {
    // Corrupt status — treat as never-attempted; the next sync rewrites it.
  }
  return { lastAttemptAt: 0, lastError: null };
}

function writeSyncStatus(status: SyncStatus): void {
  try {
    window.localStorage.setItem(STATUS_KEY, JSON.stringify(status));
  } catch {
    // Status is best-effort; the next attempt retries regardless.
  }
}

/** Forget the last-attempt status (account deleted or switched). */
export function clearSyncStatus(): void {
  try {
    window.localStorage.removeItem(STATUS_KEY);
  } catch {
    // Nothing to forget.
  }
}

// Shared in-flight sync: concurrent callers (auto trigger + manual button)
// coalesce onto the same promise instead of double-firing push/pull.
let inFlight: Promise<SyncOutcome> | null = null;

/**
 * Run one sync, coalescing with any run already in flight. Records the
 * attempt outcome so the UI can show a quiet retry note on failure.
 */
export function runSyncShared(): Promise<SyncOutcome> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const out = await syncNow();
      writeSyncStatus({ lastAttemptAt: Date.now(), lastError: null });
      return out;
    } catch (e) {
      writeSyncStatus({
        lastAttemptAt: Date.now(),
        lastError: e instanceof Error ? e.message : "Sync failed.",
      });
      throw e;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/**
 * Fire-and-forget automatic sync for background triggers. Returns true when
 * a sync actually ran and succeeded (so the caller can refresh local state).
 * Never throws; every abort path is silent by design.
 */
export async function scheduleAutoSync(): Promise<boolean> {
  try {
    if (inFlight) return false;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return false;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) return false;
    if (Date.now() - readSyncStatus().lastAttemptAt < AUTO_SYNC_COOLDOWN_MS) {
      return false;
    }
    // Signed out — stay local-only without recording a failure.
    const session = await authClient.getSession();
    if (!session.data) return false;
    await runSyncShared();
    return true;
  } catch {
    return false;
  }
}
