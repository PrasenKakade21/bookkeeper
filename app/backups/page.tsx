"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  CloudOff,
  FileJson,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import BackButton from "@/components/BackButton";
import { useSession } from "@/lib/auth-client";
import { readMarks } from "@/lib/sync/engine";
import { runSyncShared } from "@/lib/sync/auto";
import { useBooks } from "@/store/books";

function lastSavedLabel(ts: number): { absolute: string; relative: string } {
  const absolute = new Date(ts).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const diff = Date.now() - ts;
  if (diff < 60_000) return { absolute, relative: "Just now" };
  if (diff < 3_600_000) {
    const m = Math.floor(diff / 60_000);
    return { absolute, relative: `${m} min ago` };
  }
  if (diff < 86_400_000) {
    const h = Math.floor(diff / 3_600_000);
    return { absolute, relative: `${h} hr ago` };
  }
  return { absolute, relative: "Over a day ago" };
}

function downloadJson(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function dateStamp(): string {
  const d = new Date();
  const pad = (n: number) => `${n}`.padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function BackupsPage() {
  const { data: session, isPending } = useSession();
  const { books, sessions, refresh, ready } = useBooks();
  // readMarks() is SSR-safe (falls back to zeros without window).
  const [lastPushedAt, setLastPushedAt] = useState(() => readMarks().lastPushedAt);
  const [syncing, setSyncing] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exported, setExported] = useState<string | null>(null);

  const runBackup = async () => {
    if (syncing || !ready) return;
    setSyncing(true);
    setError(null);
    setFlash(null);
    try {
      const out = await runSyncShared();
      await refresh();
      setLastPushedAt(readMarks().lastPushedAt);
      const sent = out.pushedBooks + out.pushedSessions;
      setFlash(sent > 0 ? `Backed up — sent ${sent} ${sent === 1 ? "change" : "changes"}.` : "Already up to date.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Backup failed.");
    } finally {
      setSyncing(false);
    }
  };

  const exportFull = () => {
    downloadJson(`bookkeeper-backup-${dateStamp()}.json`, {
      exportedAt: new Date().toISOString(),
      app: "bookkeeper",
      version: 1,
      books,
      sessions,
    });
    setExported("full");
    window.setTimeout(() => setExported(null), 2200);
  };

  const exportBooksOnly = () => {
    downloadJson(`bookkeeper-library-${dateStamp()}.json`, {
      exportedAt: new Date().toISOString(),
      app: "bookkeeper",
      version: 1,
      books: books.map((b) => ({
        title: b.title,
        author: b.author,
        status: b.status,
        ownership: b.ownership ?? null,
        loanName: b.loanName ?? null,
        loanDate: b.loanDate ?? null,
        loanReturnBy: b.loanReturnBy ?? null,
        genre: b.genre,
        totalPages: b.totalPages,
        currentPage: b.currentPage,
        addedAt: b.addedAt,
      })),
    });
    setExported("books");
    window.setTimeout(() => setExported(null), 2200);
  };

  const saved = lastPushedAt > 0 ? lastSavedLabel(lastPushedAt) : null;

  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="relative min-h-dvh w-full max-w-[430px] bg-cream-50 pb-10 sm:border-x sm:border-line">
        <main className="px-5 pt-6">
          <div className="flex items-center gap-3">
            <BackButton fallbackHref="/profile" />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
              Backups
            </h1>
            <span className="w-10" aria-hidden />
          </div>

          <section
            aria-label="Cloud backup"
            className="mt-6 rounded-3xl border border-line bg-card px-4 py-4"
            style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
          >
            {isPending ? (
              <p className="flex items-center gap-2 text-[13px] text-ink-400">
                <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
                Checking backup status…
              </p>
            ) : !session ? (
              <>
                <p className="flex items-center gap-2 text-[14px] font-medium text-ink-900">
                  <CloudOff className="h-4 w-4 text-ink-400" strokeWidth={1.9} />
                  On this device only
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-600">
                  Your library lives in this browser and has never been saved
                  to the cloud. Sign in to back it up.
                </p>
                <Link
                  href="/login?next=/backups"
                  className="mt-3 flex h-11 w-full items-center justify-center rounded-2xl bg-forest-600 text-[14px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
                >
                  Sign in / Create account
                </Link>
              </>
            ) : (
              <>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                  Last saved to cloud
                </p>
                {saved ? (
                  <>
                    <p className="font-serif-display mt-1 text-[19px] font-semibold text-ink-900">
                      {saved.relative}
                    </p>
                    <p className="mt-0.5 text-[12.5px] tabular-nums text-ink-400">
                      {saved.absolute}
                    </p>
                  </>
                ) : (
                  <p className="font-serif-display mt-1 text-[19px] font-semibold text-ink-900">
                    Never
                  </p>
                )}
                <button
                  onClick={() => void runBackup()}
                  disabled={syncing || !ready}
                  className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-forest-600 text-[14px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {syncing ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
                  ) : (
                    <RefreshCw className="h-4 w-4" strokeWidth={2} />
                  )}
                  {syncing ? "Backing up…" : "Back up now"}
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
              </>
            )}
          </section>

          <section
            aria-labelledby="export-json"
            className="mt-3 rounded-3xl border border-line bg-card px-4 py-4"
          >
            <h2 id="export-json" className="font-serif-display text-[16px] font-semibold text-ink-900">
              Export as JSON
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-600">
              Download a copy of your data. Fully on-device — no account needed.
            </p>

            <button
              onClick={exportFull}
              className="mt-3 flex h-12 w-full items-center gap-3 rounded-2xl bg-forest-600 px-4 text-left text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
            >
              <FileJson className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} />
              <span className="flex-1">
                <span className="block text-[14px] font-medium">
                  {exported === "full" ? "Backup downloaded" : "Full backup"}
                </span>
                <span className="block text-[12px] opacity-80">
                  {books.length} {books.length === 1 ? "book" : "books"} · {sessions.length}{" "}
                  {sessions.length === 1 ? "session" : "sessions"}
                </span>
              </span>
              {exported === "full" ? (
                <Check className="h-4 w-4 shrink-0" strokeWidth={2.2} />
              ) : (
                <span className="shrink-0 text-[12px] opacity-80">JSON</span>
              )}
            </button>

            <button
              onClick={exportBooksOnly}
              className="mt-2 flex h-12 w-full items-center gap-3 rounded-2xl border border-line bg-cream-50 px-4 text-left text-ink-900 transition-colors hover:bg-cream-100"
            >
              <FileJson className="h-[18px] w-[18px] shrink-0 text-ink-600" strokeWidth={1.8} />
              <span className="flex-1">
                <span className="block text-[14px] font-medium">
                  {exported === "books" ? "Library downloaded" : "Books only"}
                </span>
                <span className="block text-[12px] text-ink-400">
                  Titles, authors and progress
                </span>
              </span>
              {exported === "books" ? (
                <Check className="h-4 w-4 shrink-0 text-forest-600" strokeWidth={2.2} />
              ) : (
                <span className="shrink-0 text-[12px] text-ink-400">JSON</span>
              )}
            </button>
          </section>

          <p className="font-serif-display mt-5 text-center text-[13px] italic text-ink-400">
            Your shelf, kept safe.
          </p>
        </main>
      </div>
    </div>
  );
}
