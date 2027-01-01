"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, CloudOff, LoaderCircle, RefreshCw } from "lucide-react";
import { signOut, useSession } from "@/lib/auth-client";
import { clearMarks, readMarks } from "@/lib/sync/engine";
import { clearSyncStatus, readSyncStatus, runSyncShared } from "@/lib/sync/auto";
import { useBooks } from "@/store/books";

function lastSyncedLabel(): string {
  try {
    const { lastPulledAt } = readMarks();
    if (!lastPulledAt) return "Never synced";
    const diff = Date.now() - lastPulledAt;
    if (diff < 60_000) return "Just now";
    if (diff < 3_600_000) {
      const m = Math.floor(diff / 60_000);
      return `${m} min ago`;
    }
    if (diff < 86_400_000) {
      const h = Math.floor(diff / 3_600_000);
      return `${h} hr ago`;
    }
    return new Date(lastPulledAt).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "Never synced";
  }
}

/**
 * Cloud sync card for the Profile page: sign-in state, Sync now, sign out.
 * The ledger always works offline; sync runs automatically on app open,
 * tab focus, and reconnect (plus this manual button), moving finished rows.
 */
export default function SyncSection() {
  const { data: session, isPending } = useSession();
  const { refresh, ready } = useBooks();
  const [syncing, setSyncing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Quiet background-failure note: refreshed on mount, on focus (an auto
  // sync may have just run), and after each manual attempt.
  const [autoFailed, setAutoFailed] = useState(false);
  // Rendered during SSR too, so the label must be mount-deferred: Date.now()
  // and localStorage differ between prerender and hydration (mismatch).
  // It (re)computes in update() below — on mount, on focus, after sync.
  const [syncedLabel, setSyncedLabel] = useState<string | null>(null);
  useEffect(() => {
    const update = () => {
      try {
        const status = readSyncStatus();
        setAutoFailed(
          status.lastError != null &&
            status.lastAttemptAt > readMarks().lastPulledAt,
        );
      } catch {
        setAutoFailed(false);
      }
      setSyncedLabel(lastSyncedLabel());
    };
    update();
    window.addEventListener("focus", update);
    return () => window.removeEventListener("focus", update);
  }, []);

  const runSync = async () => {
    if (syncing || !ready) return;
    setSyncing(true);
    setError(null);
    setFlash(null);
    try {
      const out = await runSyncShared();
      await refresh();
      setAutoFailed(false);
      setSyncedLabel(lastSyncedLabel());
      const parts: string[] = [];
      if (out.pushedBooks + out.pushedSessions > 0) {
        parts.push(
          `sent ${out.pushedBooks + out.pushedSessions} change${out.pushedBooks + out.pushedSessions === 1 ? "" : "s"}`,
        );
      }
      if (out.pulledBooks + out.pulledSessions > 0) {
        parts.push(
          `received ${out.pulledBooks + out.pulledSessions} change${out.pulledBooks + out.pulledSessions === 1 ? "" : "s"}`,
        );
      }
      setFlash(parts.length > 0 ? `Synced — ${parts.join(", ")}.` : "Already up to date.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sync failed.");
    } finally {
      setSyncing(false);
    }
  };

  const runSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      clearMarks();
      clearSyncStatus();
      setAutoFailed(false);
      setSyncedLabel("Never synced");
      setFlash(null);
      setError(null);
    } finally {
      setSigningOut(false);
    }
  };

  if (isPending) {
    return (
      <section
        aria-label="Cloud sync"
        className="rounded-3xl border border-line bg-card px-4 py-4"
      >
        <p className="flex items-center gap-2 text-[13px] text-ink-400">
          <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
          Checking sync status…
        </p>
      </section>
    );
  }

  if (!session) {
    return (
      <section
        aria-label="Cloud sync"
        className="rounded-3xl border border-line bg-card px-4 py-4"
      >
        <p className="flex items-center gap-2 text-[14px] font-medium text-ink-900">
          <CloudOff className="h-4 w-4 text-ink-400" strokeWidth={1.9} />
          On this device only
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-600">
          Your library lives in this browser. Sign in to back it up and sync
          it across devices.
        </p>
        <Link
          href="/login?next=/profile"
          className="mt-3 flex h-11 w-full items-center justify-center rounded-2xl bg-forest-600 text-[14px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
        >
          Sign in / Create account
        </Link>
      </section>
    );
  }

  return (
    <section
      aria-label="Cloud sync"
      className="rounded-3xl border border-line bg-card px-4 py-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[14px] font-medium text-ink-900">
            {session.user.name || session.user.email}
          </p>
          <p className="mt-0.5 text-[12.5px] tabular-nums text-ink-400">
            Last synced: {syncedLabel ?? "…"}
            {syncedLabel && !error && autoFailed
              ? " · couldn't reach the server — will retry"
              : null}
          </p>
        </div>
        <button
          onClick={() => void runSignOut()}
          disabled={signingOut}
          className="shrink-0 text-[12.5px] font-medium text-ink-600 transition-colors hover:text-ink-900 disabled:opacity-40"
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>

      <button
        onClick={() => void runSync()}
        disabled={syncing || !ready}
        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-forest-600 text-[14px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {syncing ? (
          <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
        ) : (
          <RefreshCw className="h-4 w-4" strokeWidth={2} />
        )}
        {syncing ? "Syncing…" : "Sync now"}
      </button>

      {flash ? (
        <p
          className="mt-2 flex items-center justify-center gap-1.5 text-[13px] font-medium text-forest-700"
          aria-live="polite"
        >
          <Check className="h-4 w-4" strokeWidth={2.2} />
          {flash}
        </p>
      ) : null}
      {error ? (
        <p className="mt-2 text-center text-[13px] text-[#9a5b5b] dark:text-[#d69f9f]" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
