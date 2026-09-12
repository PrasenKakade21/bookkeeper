"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock3, History, OctagonX, Timer } from "lucide-react";
import BookCover from "./BookCover";
import EndSessionDialog from "./EndSessionDialog";
import { formatSessionLabel, type Book } from "@/data/books";
import { formatClock, minutesBetween, useNow } from "@/hooks/useNow";
import { useBooks } from "@/store/books";

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="h-[6px] w-full overflow-hidden rounded-full bg-cream-200">
      <div
        className="h-full rounded-full bg-forest-600 transition-[width] duration-300"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

export default function CurrentlyReadingCard({ book }: { book: Book }) {
  const { addSession, endActiveSession, getSessions, activeSession } = useBooks();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const now = useNow(10_000);

  // Everything derives from the store so the card always reflects live data.
  const pct = book.totalPages > 0 ? Math.round((book.currentPage / book.totalPages) * 100) : 0;
  const mine = activeSession?.bookId === book.id ? activeSession : null;
  const last = useMemo(() => getSessions(book.id)[0], [getSessions, book.id]);
  const maxPage =
    book.totalPages > 0
      ? Math.max(book.currentPage, book.totalPages)
      : book.currentPage + 500;

  const handleSave = (result: { toPage: number; minutes: number }) => {
    if (!mine) return;
    addSession(book.id, { fromPage: mine.startPage, toPage: result.toPage, minutes: result.minutes });
    endActiveSession();
    setDialogOpen(false);
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 2400);
  };

  return (
    <article className="rounded-3xl border border-line bg-card p-4" style={{ boxShadow: "0 12px 32px -20px rgba(43,42,38,0.25)" }}>
      {/* ongoing or most recent session — live from the store */}
      {mine ? (
        <p className="mb-3 flex items-center gap-2 border-b border-cream-200 pb-3 text-[12.5px]" aria-live="polite">
          <Clock3 className="h-4 w-4 shrink-0 text-forest-600" strokeWidth={1.9} />
          <span className="font-semibold text-ink-900">Ongoing Session</span>
          <span className="tabular-nums text-ink-600">
            · {minutesBetween(mine.startedAt, now)} min · started {formatClock(mine.startedAt)}
          </span>
        </p>
      ) : last ? (
        <p className="mb-3 flex items-center gap-2 border-b border-cream-200 pb-3 text-[12.5px]">
          <History className="h-4 w-4 shrink-0 text-ink-400" strokeWidth={1.9} />
          <span className="font-semibold text-ink-900">Previous Session</span>
          <span className="tabular-nums text-ink-600">
            · {formatSessionLabel(last.createdAt)} · {last.pages} {last.pages === 1 ? "page" : "pages"} · {last.minutes} min
          </span>
        </p>
      ) : null}

      <div className="flex gap-4">
        <Link href={`/book/${book.id}`} aria-label={`View details for ${book.title}`}>
          <BookCover book={book} size="featured" />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-forest-500">
            Now reading
          </p>
          <Link href={`/book/${book.id}`} className="mt-1 w-fit max-w-full">
            <h3 className="font-serif-display text-[19px] font-semibold leading-snug text-ink-900 hover:underline hover:decoration-cream-300 hover:underline-offset-4">
              {book.title}
            </h3>
          </Link>
          <p className="mt-0.5 truncate text-[13px] text-ink-600">{book.author}</p>

          {mine ? (
            <p className="mt-2 text-[12.5px] tabular-nums text-ink-600">
              Reading from page {mine.startPage}
            </p>
          ) : last ? (
            <p className="mt-2 text-[12.5px] tabular-nums text-ink-600">
              Pages {last.fromPage} → {last.toPage}
            </p>
          ) : null}

          <div className="mt-2.5 flex items-center gap-2">
            <div className="flex-1">
              <ProgressBar value={pct} />
            </div>
            <span className="text-[12px] font-semibold tabular-nums text-ink-900">{pct}%</span>
          </div>
          <p className="mt-1.5 text-[12.5px] tabular-nums text-ink-600">
            {book.currentPage} <span className="text-ink-400">/ {book.totalPages} pages</span>
          </p>

          {mine ? (
            <div className="mt-3 flex items-center gap-2">
              <button
                onClick={() => setDialogOpen(true)}
                className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-forest-600 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
              >
                <Timer className="h-4 w-4" strokeWidth={2} />
                End Session
              </button>
              <button
                onClick={endActiveSession}
                title="Discard this session (no pages saved)"
                aria-label="Discard ongoing session"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-ink-400 transition-colors hover:bg-cream-100 hover:text-ink-600"
              >
                <OctagonX className="h-4 w-4" strokeWidth={1.9} />
              </button>
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-2">
              <Link
                href={`/book/${book.id}/session`}
                className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-forest-600 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
              >
                {last ? "Continue Session" : "Start Session"}
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </Link>
            </div>
          )}
        </div>
      </div>

      {mine ? (
        <div className="mt-3 flex items-center justify-between border-t border-cream-200 pt-3">
          {savedFlash ? (
            <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-forest-700" aria-live="polite">
              <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
              Session saved to your ledger
            </span>
          ) : (
            <span className="text-[12px] tabular-nums text-ink-400">
              {minutesBetween(mine.startedAt, now)} min elapsed
            </span>
          )}
          <Link
            href={`/book/${book.id}/session`}
            className="text-[12.5px] font-medium text-ink-600 transition-colors hover:text-forest-700"
          >
            Open full session →
          </Link>
        </div>
      ) : null}

      {dialogOpen && mine ? (
        <EndSessionDialog
          key={mine.startedAt}
          startPage={mine.startPage}
          maxPage={maxPage}
          defaultMinutes={minutesBetween(mine.startedAt, now)}
          onClose={() => setDialogOpen(false)}
          onSave={handleSave}
        />
      ) : null}
    </article>
  );
}
