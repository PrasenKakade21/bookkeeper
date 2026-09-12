"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  BookOpenText,
  Check,
  ChevronRight,
  CirclePlay,
  Ellipsis,
  Leaf,
  OctagonX,
  Timer,
} from "lucide-react";
import BackButton from "@/components/BackButton";
import BookCover from "@/components/BookCover";
import EndSessionDialog from "@/components/EndSessionDialog";
import { formatSessionLabel } from "@/data/books";
import { formatClock, minutesBetween, useNow } from "@/hooks/useNow";
import { useBooks } from "@/store/books";

const QUOTES = [
  "Small, consistent steps lead to remarkable progress.",
  "A reader lives a thousand lives before he dies.",
  "There is no friend as loyal as a book.",
  "Reading is to the mind what exercise is to the body.",
];

function quoteFor(bookId: string): string {
  if (bookId === "daily-stoic") {
    return "The impediment to action advances action. What stands in the way becomes the way.";
  }
  let hash = 0;
  for (let i = 0; i < bookId.length; i++) hash = (hash * 31 + bookId.charCodeAt(i)) >>> 0;
  return QUOTES[hash % QUOTES.length];
}

export default function ReadingSessionPage() {
  const params = useParams<{ id: string }>();
  const { getBook, getSessions, activeSession, startSession, endActiveSession, addSession, ready } =
    useBooks();
  const book = ready ? getBook(params.id) : undefined;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const now = useNow();

  if (!ready) {
    return (
      <div className="flex min-h-dvh justify-center bg-cream-100">
        <div className="flex w-full max-w-[430px] flex-col items-center justify-center gap-3 bg-cream-50 px-8 text-center sm:border-x sm:border-line">
          <p className="text-[13.5px] text-ink-600">Opening your library…</p>
        </div>
      </div>
    );
  }

  if (!book) {
    return (
      <div className="flex min-h-dvh justify-center bg-cream-100">
        <div className="flex w-full max-w-[430px] flex-col items-center justify-center gap-3 bg-cream-50 px-8 text-center sm:border-x sm:border-line">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-cream-100 text-ink-400">
            <BookOpenText className="h-5 w-5" strokeWidth={1.7} />
          </span>
          <h1 className="font-serif-display text-[20px] font-semibold text-ink-900">
            This book isn&apos;t on your shelf
          </h1>
          <Link
            href="/library"
            className="mt-2 rounded-full bg-forest-600 px-5 py-2.5 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700"
          >
            Back to My Library
          </Link>
        </div>
      </div>
    );
  }

  const mine = activeSession?.bookId === book.id ? activeSession : null;
  const otherActive = activeSession && !mine ? activeSession : null;
  const otherBook = otherActive ? getBook(otherActive.bookId) : undefined;
  const finished = book.totalPages > 0 && book.currentPage >= book.totalPages;

  const startPage = book.currentPage;
  const maxPage = book.totalPages > 0 ? Math.max(startPage, book.totalPages) : startPage + 500;
  const pct = book.totalPages > 0 ? Math.round((startPage / book.totalPages) * 100) : null;
  const elapsedMin = mine ? minutesBetween(mine.startedAt, now) : 0;
  const history = getSessions(book.id);
  const visible = expanded ? history : history.slice(0, 4);

  const handleSave = (result: { toPage: number; minutes: number }) => {
    if (!mine) return;
    addSession(book.id, { fromPage: mine.startPage, toPage: result.toPage, minutes: result.minutes });
    endActiveSession();
    setDialogOpen(false);
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 2400);
  };

  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="relative min-h-dvh w-full max-w-[430px] bg-cream-50 pb-10 sm:border-x sm:border-line">
        <main className="px-5 pt-6">
          <div className="flex items-center gap-3">
            <BackButton fallbackHref={`/book/${book.id}`} />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900">
              Reading Session
            </h1>
            <button
              aria-label="More options"
              className="flex h-10 w-10 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-cream-100 hover:text-ink-600"
            >
              <Ellipsis className="h-5 w-5" strokeWidth={2} />
            </button>
          </div>

          {/* Book header */}
          <div className="mt-5 flex gap-4">
            <BookCover book={book} size="featured" />
            <div className="flex min-w-0 flex-1 flex-col justify-center">
              <h2 className="font-serif-display text-[21px] font-semibold leading-snug text-ink-900">
                {book.title}
              </h2>
              <p className="mt-0.5 text-[13.5px] text-ink-600">{book.author}</p>
              <p className="font-serif-display mt-2 text-[14px] italic leading-relaxed text-ink-600">
                “{quoteFor(book.id)}”
              </p>
            </div>
          </div>

          {/* Current page / progress */}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-3xl border border-line bg-card px-4 py-4">
              <p className="text-[12px] font-medium text-ink-600">Current Page</p>
              <p className="mt-1 tabular-nums text-ink-900">
                <span className="font-serif-display text-[30px] font-semibold leading-none">{startPage}</span>
                {book.totalPages > 0 ? (
                  <span className="ml-1.5 text-[13px] text-ink-400">of {book.totalPages}</span>
                ) : (
                  <span className="ml-1.5 text-[13px] text-ink-400">so far</span>
                )}
              </p>
            </div>
            <div className="rounded-3xl border border-line bg-card px-4 py-4">
              <p className="text-[12px] font-medium text-ink-600">Progress</p>
              {pct != null ? (
                <>
                  <p className="font-serif-display mt-1 text-[30px] font-semibold tabular-nums leading-none text-ink-900">
                    {pct}%
                  </p>
                  <div className="mt-2.5 h-[7px] w-full overflow-hidden rounded-full bg-cream-200">
                    <div className="h-full rounded-full bg-forest-600" style={{ width: `${pct}%` }} />
                  </div>
                </>
              ) : (
                <p className="mt-1 text-[13px] leading-snug text-ink-400">
                  Add a page count to track progress.
                </p>
              )}
            </div>
          </div>

          {/* Start / live / blocked */}
          {finished ? (
            <div className="mt-3 rounded-3xl border border-line bg-card px-4 py-5 text-center">
              <p className="font-serif-display text-[16px] font-semibold text-ink-900">
                You&apos;ve finished this book — lovely.
              </p>
              <p className="mt-1 text-[13px] text-ink-600">
                Your past sessions are kept below for remembrance.
              </p>
            </div>
          ) : mine ? (
            <section
              aria-label="Session in progress"
              className="mt-3 rounded-3xl border border-forest-600/25 bg-[#eef2e8] px-4 py-4"
            >
              <h3 className="font-serif-display flex items-center gap-2 text-[16px] font-semibold text-ink-900">
                <span className="relative flex h-2.5 w-2.5" aria-hidden>
                  <span className="absolute h-full w-full rounded-full bg-forest-600" />
                </span>
                Session in Progress
              </h3>
              <p className="mt-2 tabular-nums text-ink-900" aria-live="polite">
                <span className="font-serif-display text-[30px] font-semibold leading-none">{elapsedMin}</span>
                <span className="ml-1.5 text-[13px] text-ink-600">
                  min · started {formatClock(mine.startedAt)} · page {mine.startPage}
                </span>
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    endActiveSession();
                  }}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-line bg-card text-[13.5px] font-medium text-ink-600 transition-colors hover:bg-cream-100"
                >
                  <OctagonX className="h-4 w-4" strokeWidth={1.9} />
                  Discard
                </button>
                <button
                  onClick={() => setDialogOpen(true)}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-forest-600 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
                >
                  <Timer className="h-4 w-4" strokeWidth={2} />
                  End Session
                </button>
              </div>
              {savedFlash ? (
                <p className="mt-2 flex items-center justify-center gap-1.5 text-[13px] font-medium text-forest-700" aria-live="polite">
                  <Check className="h-4 w-4" strokeWidth={2.2} />
                  Session saved to your ledger
                </p>
              ) : null}
            </section>
          ) : otherActive ? (
            <div className="mt-3 rounded-3xl border border-line bg-card px-4 py-4 text-center">
              <p className="text-[13.5px] text-ink-600">
                You&apos;re in the middle of{" "}
                <span className="font-serif-display font-semibold text-ink-900">
                  {otherBook?.title ?? "another book"}
                </span>
                .
              </p>
              <Link
                href={`/book/${otherActive.bookId}/session`}
                className="mt-2 inline-flex items-center gap-1 text-[13.5px] font-medium text-forest-600 hover:text-forest-700"
              >
                Go to that session
                <ChevronRight className="h-4 w-4" strokeWidth={2} />
              </Link>
            </div>
          ) : (
            <section
              aria-label="Start a session"
              className="mt-3 rounded-3xl border border-line bg-card px-4 py-4"
              style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
            >
              <h3 className="font-serif-display flex items-center gap-2 text-[16px] font-semibold text-ink-900">
                <Leaf className="h-4 w-4 text-forest-500" strokeWidth={1.8} />
                Start a Session
              </h3>
              <p className="mt-0.5 pl-6 text-[12.5px] text-ink-600">
                Settle in — we&apos;ll keep the time while you read.
              </p>
              <button
                onClick={() => startSession(book.id, startPage)}
                className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-forest-600 text-[15px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
              >
                <CirclePlay className="h-5 w-5" strokeWidth={1.9} />
                Start Session
              </button>
              {savedFlash ? (
                <p className="mt-2 flex items-center justify-center gap-1.5 text-[13px] font-medium text-forest-700" aria-live="polite">
                  <Check className="h-4 w-4" strokeWidth={2.2} />
                  Session saved to your ledger
                </p>
              ) : null}
            </section>
          )}

          {/* Recent sessions */}
          <section aria-labelledby="recent-sessions" className="mt-7">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 id="recent-sessions" className="font-serif-display text-[19px] font-semibold text-ink-900">
                Recent Sessions
              </h2>
              {history.length > 4 ? (
                <button
                  onClick={() => setExpanded((v) => !v)}
                  className="flex items-center gap-0.5 text-[12.5px] font-medium text-ink-600 transition-colors hover:text-forest-700"
                >
                  {expanded ? "Show less" : "See All"}
                  <ChevronRight className={`h-3.5 w-3.5 transition-transform ${expanded ? "-rotate-90" : ""}`} strokeWidth={2} />
                </button>
              ) : null}
            </div>
            {visible.length > 0 ? (
              <ul
                className="divide-y divide-cream-200 rounded-3xl border border-line bg-card px-4"
                style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
              >
                {visible.map((s) => (
                  <li
                    key={s.id}
                    className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 py-3 text-[13px] tabular-nums sm:grid-cols-[86px_1fr_auto_auto] sm:gap-x-4"
                  >
                    <span className="font-medium text-ink-900">{formatSessionLabel(s.createdAt)}</span>
                    <span className="text-ink-600">
                      {s.fromPage} → {s.toPage}
                    </span>
                    <span className="text-ink-600">
                      {s.pages} {s.pages === 1 ? "page" : "pages"}
                    </span>
                    <span className="text-right text-ink-400 sm:text-left">{s.minutes} min</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-3xl border border-dashed border-line bg-card p-5 text-center text-[13px] text-ink-600">
                No sessions yet — start your first one above.
              </p>
            )}
          </section>

          <figure
            className="mt-5 flex items-center gap-3 rounded-3xl bg-[#eef2e8] px-5 py-4"
            aria-label="Reading quote"
          >
            <span aria-hidden className="font-serif-display text-[34px] font-semibold leading-none text-forest-600">
              “
            </span>
            <blockquote className="font-serif-display flex-1 text-[15px] italic leading-relaxed text-ink-900">
              {quoteFor(book.id)}
            </blockquote>
            <Leaf aria-hidden className="h-8 w-8 shrink-0 text-forest-500" strokeWidth={1.2} />
          </figure>
        </main>
      </div>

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
    </div>
  );
}
