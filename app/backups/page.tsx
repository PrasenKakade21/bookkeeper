"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  CloudOff,
  FileJson,
  FileUp,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import BackButton from "@/components/BackButton";
import BottomNav from "@/components/BottomNav";
import { useSession } from "@/lib/auth-client";
import {
  buildDeviceBackup,
  isDeviceBackup,
  restoreDeviceBackup,
} from "@/lib/db/backup";
import type { DeviceBackup, RestoreCounts } from "@/lib/db/backup";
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
  // Rendered during SSR too, so reading localStorage + Date.now() must be
  // mount-deferred to avoid a prerender/hydration mismatch.
  const [saved, setSaved] = useState<{ absolute: string; relative: string } | null>(null);

  useEffect(() => {
    const update = () => {
      const ts = readMarks().lastPushedAt;
      setSaved(ts > 0 ? lastSavedLabel(ts) : null);
    };
    update();
    window.addEventListener("focus", update);
    return () => window.removeEventListener("focus", update);
  }, []);
  const [syncing, setSyncing] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exported, setExported] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [staged, setStaged] = useState<{ backup: DeviceBackup; fileName: string } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{ done: number; total: number } | null>(null);
  const [restoreResult, setRestoreResult] = useState<RestoreCounts | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const runBackup = async () => {
    if (syncing || !ready) return;
    setSyncing(true);
    setError(null);
    setFlash(null);
    try {
      const out = await runSyncShared();
      await refresh();
      const ts = readMarks().lastPushedAt;
      setSaved(ts > 0 ? lastSavedLabel(ts) : null);
      const sent = out.pushedBooks + out.pushedSessions;
      setFlash(sent > 0 ? `Backed up — sent ${sent} ${sent === 1 ? "change" : "changes"}.` : "Already up to date.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Backup failed.");
    } finally {
      setSyncing(false);
    }
  };

  const exportFull = async () => {
    if (exporting || !ready) return;
    setExporting(true);
    try {
      // Straight from the on-device DB (complete rows + LWW clocks), so the
      // file doubles as a restorable backup — not just screen state.
      const backup = await buildDeviceBackup();
      downloadJson(`bookkeeper-backup-${dateStamp()}.json`, backup);
      setExported("full");
      window.setTimeout(() => setExported(null), 2200);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setExporting(false);
    }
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

  const onPickFile = async (file: File | undefined) => {
    setRestoreError(null);
    setRestoreResult(null);
    setStaged(null);
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isDeviceBackup(parsed)) {
        // The Books-only export is a human-readable list, not a backup.
        const looksBooksOnly =
          typeof parsed === "object" &&
          parsed !== null &&
          Array.isArray((parsed as { books?: unknown }).books);
        setRestoreError(
          looksBooksOnly
            ? "That looks like a Books-only export, which can't be restored — restore needs a Full backup file."
            : "That file isn't a Bookkeeper full backup.",
        );
        return;
      }
      setStaged({ backup: parsed, fileName: file.name });
    } catch {
      setRestoreError("Couldn't read that file — is it valid JSON?");
    }
  };

  const runRestore = async () => {
    if (restoring || !staged || !ready) return;
    setRestoring(true);
    setRestoreError(null);
    setRestoreResult(null);
    setRestoreProgress(null);
    try {
      const counts = await restoreDeviceBackup(staged.backup, (done, total) =>
        setRestoreProgress({ done, total }),
      );
      await refresh();
      setRestoreResult(counts);
      setStaged(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      setRestoreError(e instanceof Error ? e.message : "Restore failed.");
    } finally {
      setRestoring(false);
      setRestoreProgress(null);
    }
  };

  const restoreSummary = (r: RestoreCounts): string => {
    const parts = [
      `${r.books.restored} ${r.books.restored === 1 ? "book" : "books"}`,
      `${r.sessions.restored} ${r.sessions.restored === 1 ? "session" : "sessions"}`,
    ];
    const skipped = r.books.skipped + r.sessions.skipped;
    if (skipped > 0) parts.push(`${skipped} already up to date`);
    if (r.books.failed + r.sessions.failed > 0) {
      parts.push(`${r.books.failed + r.sessions.failed} failed`);
    }
    if (r.unreadable > 0) parts.push(`${r.unreadable} unreadable ${r.unreadable === 1 ? "row" : "rows"} skipped`);
    if (r.activeRestored) parts.push("live timer restored");
    return `Restored — ${parts.join(", ")}.`;
  };

  return (
    <div className="min-h-dvh bg-cream-50 md:pl-60 lg:pl-64">
      <main className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6 sm:px-8 md:pt-10">
        <div className="flex items-center gap-3">
          <BackButton fallbackHref="/profile" />
          <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
            Backups
          </h1>
          <span className="w-10" aria-hidden />
        </div>

        <section
          aria-label="Cloud backup"
          className="mt-6 rounded-3xl border border-line bg-card px-4 py-4 sm:px-5 sm:py-5"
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

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <section
            aria-labelledby="export-json"
            className="flex flex-col rounded-3xl border border-line bg-card px-4 py-4 sm:px-5 sm:py-5"
          >
            <h2 id="export-json" className="font-serif-display text-[16px] font-semibold text-ink-900">
              Export as JSON
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-600">
              Download a copy of your data. Fully on-device — no account needed.
            </p>

            <button
              onClick={() => void exportFull()}
              disabled={exporting || !ready}
              className="mt-3 flex h-12 w-full items-center gap-3 rounded-2xl bg-forest-600 px-4 text-left text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-40"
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
                  Titles, authors and progress — not restorable
                </span>
              </span>
              {exported === "books" ? (
                <Check className="h-4 w-4 shrink-0 text-forest-600" strokeWidth={2.2} />
              ) : (
                <span className="shrink-0 text-[12px] text-ink-400">JSON</span>
              )}
            </button>
          </section>

          <section
            aria-labelledby="restore-backup"
            className="flex flex-col rounded-3xl border border-line bg-card px-4 py-4 sm:px-5 sm:py-5"
          >
            <h2 id="restore-backup" className="font-serif-display text-[16px] font-semibold text-ink-900">
              Restore from backup
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-600">
              Merge a Full backup file back in. Rows already here (or newer)
              are left alone — restoring never overwrites.
            </p>

            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              aria-label="Choose backup file"
              onChange={(e) => void onPickFile(e.target.files?.[0])}
            />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={restoring || !ready}
              className="mt-3 flex h-12 w-full items-center gap-3 rounded-2xl border border-line bg-cream-50 px-4 text-left text-ink-900 transition-colors hover:bg-cream-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <FileUp className="h-[18px] w-[18px] shrink-0 text-ink-600" strokeWidth={1.8} />
              <span className="flex-1">
                <span className="block text-[14px] font-medium">
                  {staged ? staged.fileName : "Choose backup file"}
                </span>
                <span className="block text-[12px] text-ink-400">
                  {staged
                    ? `${staged.backup.books.length} books · ${staged.backup.sessions.length} sessions`
                    : "Full backup JSON"}
                </span>
              </span>
            </button>

            {staged ? (
              <button
                onClick={() => void runRestore()}
                disabled={restoring || !ready}
                className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-forest-600 text-[14px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {restoring || restoreProgress ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
                ) : null}
                {restoreProgress
                  ? `Restoring… ${restoreProgress.done}/${restoreProgress.total}`
                  : restoring
                    ? "Restoring…"
                    : "Restore now"}
              </button>
            ) : null}
            {restoreResult ? (
              <p
                className="mt-2 flex items-center justify-center gap-1.5 text-[13px] font-medium text-forest-700"
                aria-live="polite"
              >
                <Check className="h-4 w-4" strokeWidth={2.2} />
                {restoreSummary(restoreResult)}
              </p>
            ) : null}
            {restoreError ? (
              <p className="mt-2 text-center text-[13px] text-[#9a5b5b] dark:text-[#d69f9f]" role="alert">
                {restoreError}
              </p>
            ) : null}
          </section>
          </div>

          <p className="font-serif-display mt-6 text-center text-[13px] italic text-ink-400">
            Your shelf, kept safe.
          </p>
      </main>
      <BottomNav desktopOnly />
    </div>
  );
}
