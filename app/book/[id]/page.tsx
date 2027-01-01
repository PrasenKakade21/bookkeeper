"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BookOpenText,
  ChevronRight,
  ImagePlus,
  LoaderCircle,
  Pencil,
  RefreshCw,
  Star,
  Timer,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import BackButton from "@/components/BackButton";
import BookCover from "@/components/BookCover";
import BottomNav from "@/components/BottomNav";
import StatusEditor from "@/components/StatusEditor";
import { useBooks } from "@/store/books";
import { localBookCoverUrl, revokeLocalUrl } from "@/lib/localbooks/files";
import { coverProxyUrl } from "@/lib/covers";
import { searchCoverByTitleAuthor } from "@/lib/import/covers";
import { getOpenLibraryInfo, isDetailsFresh } from "@/lib/openlibrary";

function formatCount(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    return `${k >= 100 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, "")}K`;
  }
  return `${n}`;
}

function Stars({ average }: { average: number }) {
  return (
    <span className="flex items-center gap-[3px]" aria-label={`Rated ${average.toFixed(1)} out of 5`}>
      {Array.from({ length: 5 }).map((_, i) => {
        const filled = average >= i + 0.75;
        const half = !filled && average >= i + 0.25;
        return (
          <Star
            key={i}
            className="h-4 w-4"
            strokeWidth={1.6}
            fill={filled ? "#d68c45" : half ? "url(#half)" : "none"}
            color={filled || half ? "#d68c45" : "#a09a8c"}
          />
        );
      })}
      <svg width="0" height="0" aria-hidden>
        <defs>
          <linearGradient id="half">
            <stop offset="50%" stopColor="#d68c45" />
            <stop offset="50%" stopColor="transparent" />
          </linearGradient>
        </defs>
      </svg>
    </span>
  );
}

/**
 * Cover pulled from the ebook's own file (EPUB embedded cover). Shows the
 * `fallback` (typographic cover) until the blob URL resolves, and revokes
 * the URL on unmount. Plain <img>: blob URLs can't go through next/image.
 */
function EbookCover({
  fileId,
  title,
  fallback,
}: {
  fileId: string;
  title: string;
  fallback: React.ReactNode;
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const next = await localBookCoverUrl(fileId);
        if (!cancelled) setUrl(next);
      } catch {
        // No embedded cover — the typographic fallback stands.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fileId]);
  useEffect(
    () => () => {
      revokeLocalUrl(url);
    },
    // Revoke the blob URL once on unmount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  if (!url) return <>{fallback}</>;
  return (
    <>
      <div
        className="overflow-hidden rounded-[12px] border"
        style={{
          borderColor: "rgba(43,42,38,0.14)",
          boxShadow: "0 24px 48px -24px rgba(43,42,38,0.45)",
        }}
      >
        {/* Plain <img>: blob URLs need no optimizer, same as avatar covers. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={`Cover of ${title}`}
          className="h-[216px] w-[152px] object-cover"
        />      </div>
      <p className="mt-2 text-[11px] text-ink-400">Cover from your ebook file</p>
    </>
  );
}

export default function BookDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { getBook, enrichBook, updateBook, ready, deleteBook, getSessions } = useBooks();
  const book = ready ? getBook(params.id) : undefined;
  // Enrichment is fetched on demand and persisted on the book — revisits
  // never hit the network again unless the user taps refresh.
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  // Cover-only fetch for books showing their typographic cover.
  const [coverLoading, setCoverLoading] = useState(false);
  const [coverMissing, setCoverMissing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const sessionCount = book ? getSessions(book.id).length : 0;

  const confirmDelete = async () => {
    if (!book || deleting) return;
    const bookId = book.id;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteBook(bookId);
      router.push("/library");
    } catch {
      setDeleteError("Could not delete this book — please try again.");
      setDeleting(false);
    }
  };

  const loadDetails = async () => {
    if (!book || loading) return;
    // Fresh details (fetched within the TTL) need no refetch — an
    // accidental second tap costs zero network.
    if (isDetailsFresh(book.details)) return;
    const targetId = book.id;
    const snapshot = book;
    setLoading(true);
    setLoadFailed(false);
    try {
      const info = await getOpenLibraryInfo(snapshot);
      if (info) {
        enrichBook(targetId, info);
      } else {
        setLoadFailed(true);
      }
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  // Cover-only lookup for books showing their typographic cover — lighter
  // than the full details enrich above, and retryable: a cover added to
  // Open Library after a failed attempt can be picked up later.
  const fetchCover = async () => {
    if (!book || coverLoading) return;
    const targetId = book.id;
    const snapshot = book;
    setCoverLoading(true);
    setCoverMissing(false);
    try {
      const url = await searchCoverByTitleAuthor(snapshot.title, snapshot.author);
      if (url) {
        await updateBook(targetId, { coverUrl: url });
      } else {
        setCoverMissing(true);
      }
    } catch {
      setCoverMissing(true);
    } finally {
      setCoverLoading(false);
    }
  };

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-cream-50 px-5 sm:px-8 md:pl-60 lg:pl-64">
        <div className="flex w-full max-w-md flex-col items-center justify-center gap-3 text-center">
          <LoaderCircle className="h-6 w-6 animate-spin text-ink-400" strokeWidth={2} />
          <p className="text-[13.5px] text-ink-600">Opening your library…</p>
        </div>
        <BottomNav active="library" desktopOnly />
      </div>
    );
  }

  if (!book) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-cream-50 px-5 sm:px-8 md:pl-60 lg:pl-64">
        <div className="flex w-full max-w-md flex-col items-center justify-center gap-3 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-cream-100 text-ink-400">
            <BookOpenText className="h-5 w-5" strokeWidth={1.7} />
          </span>
          <h1 className="font-serif-display text-[20px] font-semibold text-ink-900">
            This book isn&apos;t on your shelf
          </h1>
          <p className="text-[13.5px] leading-relaxed text-ink-600">
            The shelf mark you followed doesn&apos;t match anything in your ledger.
          </p>
          <Link
            href="/library"
            className="mt-2 rounded-full bg-forest-600 px-5 py-2.5 text-[13.5px] font-medium text-cream-50 transition-colors hover:bg-forest-700"
          >
            Back to My Library
          </Link>
        </div>
        <BottomNav active="library" desktopOnly />
      </div>
    );
  }

  const details = book.details ?? null;
  // Fresh details make Refresh a no-op (see loadDetails) — say so on the
  // button instead of spinning through 3 redundant fetches.
  const detailsFresh = isDetailsFresh(details);
  const coverUrl = book.coverUrl ?? null;
  const isRemoteCover = !!coverUrl && /^https?:\/\//.test(coverUrl);
  const pages = book.totalPages;
  const pct =
    book.status === "reading" && book.totalPages > 0
      ? Math.round((book.currentPage / book.totalPages) * 100)
      : null;
  const description =
    details?.description && details.description.length > 750
      ? `${details.description.slice(0, 750).trimEnd()}…`
      : (details?.description ?? null);

  const progressCard =
    pct != null ? (
      <div className="w-full rounded-2xl border border-line bg-card px-4 py-3.5 text-left">
        <div className="flex items-center justify-between text-[12.5px]">
          <span className="font-medium text-ink-600">Reading progress</span>
          <span className="font-semibold tabular-nums text-ink-900">{pct}%</span>
        </div>
        <div className="mt-2 h-[6px] w-full overflow-hidden rounded-full bg-cream-200">
          <div
            className="h-full rounded-full bg-forest-600"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-1.5 text-[12.5px] tabular-nums text-ink-600">
          {book.currentPage} <span className="text-ink-400">/ {book.totalPages} pages</span>
        </p>
      </div>
    ) : null;

  const primaryActions = (
    <>
      {book.kind === "ebook" ? (
        <button
          // Replace (not a Link): the reader replaces this entry on
          // exit, so Back from here returns to the library — not to
          // a duplicate of this page via the reader.
          onClick={() => router.replace(`/book/${book.id}/read`)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-forest-600 text-[15px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
        >
          <BookOpenText className="h-[18px] w-[18px]" strokeWidth={1.9} />
          Read Now
        </button>
      ) : null}

      <Link
        href={`/book/${book.id}/session`}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-card text-[14.5px] font-medium text-ink-900 transition-colors hover:bg-cream-100"
      >
        <Timer className="h-[18px] w-[18px] text-forest-600" strokeWidth={1.9} />
        Reading Session
        <ChevronRight className="h-4 w-4 text-ink-400" strokeWidth={2} />
      </Link>
    </>
  );

  return (
    <div className="min-h-dvh bg-cream-50 md:pl-60 lg:pl-64">
      <div className="relative mx-auto min-h-dvh w-full max-w-4xl px-5 pb-16 pt-6 sm:px-8 md:pt-10">
        <main>
          <div className="flex items-center justify-between">
            <BackButton />
            <Link
              href={`/book/${book.id}/edit`}
              aria-label="Edit book"
              title="Edit book"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-card text-ink-600 transition-colors hover:bg-cream-100 hover:text-ink-900"
            >
              <Pencil className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </Link>
          </div>

          <div className="mt-6 md:mt-8 md:grid md:grid-cols-12 md:items-start md:gap-8">
            {/* Left column on md+: sticky cover, progress & primary CTAs */}
            <aside className="flex flex-col items-center text-center md:sticky md:top-8 md:col-span-4">
              {isRemoteCover ? (
                <div
                  className="overflow-hidden rounded-[12px] border"
                  style={{
                    borderColor: "rgba(43,42,38,0.14)",
                    boxShadow: "0 24px 48px -24px rgba(43,42,38,0.45)",
                  }}
                >
                  <Image
                    src={coverProxyUrl(coverUrl as string)}
                    alt={`Cover of ${book.title}`}
                    width={152}
                    height={216}
                    className="h-[216px] w-[152px] object-cover"
                    priority
                  />
                </div>
              ) : book.kind === "ebook" && book.localFileId ? (
                <EbookCover
                  fileId={book.localFileId}
                  title={book.title}
                  fallback={<BookCover book={book} size="large" />}
                />
              ) : (
                <BookCover book={book} size="large" />
              )}
              {isRemoteCover ? (
                <p className="mt-2 text-[11px] text-ink-400">Cover via Open Library</p>
              ) : loading ? (
                <p className="mt-2 text-[11px] text-ink-400">Looking up cover…</p>
              ) : null}
              {!isRemoteCover && !(book.kind === "ebook" && book.localFileId) ? (
                <div className="mt-1.5 flex flex-col items-center gap-1">
                  {coverLoading ? (
                    <p className="flex items-center gap-1.5 text-[11px] text-ink-400" aria-live="polite">
                      <LoaderCircle className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                      Finding cover on Open Library…
                    </p>
                  ) : (
                    <>
                      {coverMissing ? (
                        <p className="text-[11px] text-ink-400">No cover found on Open Library yet.</p>
                      ) : null}
                      <button
                        onClick={() => void fetchCover()}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-forest-600 transition-colors hover:text-forest-700"
                      >
                        <ImagePlus className="h-3.5 w-3.5" strokeWidth={2} />
                        {coverMissing ? "Try again" : "Fetch cover from Open Library"}
                      </button>
                    </>
                  )}
                </div>
              ) : null}

              <div className="mt-5 hidden w-full flex-col gap-3 md:flex">
                {progressCard}
                {primaryActions}
              </div>
            </aside>

            {/* Right column on md+: title, status, metadata, description & subjects */}
            <div className="mt-4 md:col-span-8 md:mt-0">
              <StatusEditor
                book={book}
                header={
                  <div className="flex w-full flex-col items-center text-center md:items-start md:text-left">
                    <h1 className="font-serif-display text-[24px] font-semibold leading-tight text-ink-900 md:text-[30px]">
                      {book.title}
                    </h1>
                    <p className="mt-1 text-[14px] text-ink-600 md:text-[15px]">{book.author}</p>
                    {book.kind === "ebook" ? (
                      <span className="mt-2 inline-block rounded-full border border-line bg-card px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-600">
                        Ebook
                      </span>
                    ) : null}
                  </div>
                }
              >
                <div className="flex w-full flex-col items-center text-center md:items-start md:text-left">
                  {details?.ratingAverage != null ? (
                    <div className="mt-3 flex flex-col items-center gap-1 md:flex-row md:gap-2.5">
                      <Stars average={details.ratingAverage} />
                      <p className="text-[12.5px] tabular-nums text-ink-600">
                        {details.ratingAverage.toFixed(1)}
                        {details.ratingCount != null ? ` (${formatCount(details.ratingCount)} ratings)` : ""} · Open Library
                      </p>
                    </div>
                  ) : null}

                  <dl className="mt-5 grid w-full grid-cols-3 gap-2.5">
                    {[
                      { label: "Pages", value: `${pages}` },
                      { label: "Published", value: book.publishYear ? `${book.publishYear}` : "—" },
                      { label: "Added", value: book.addedAt },
                    ].map((s) => (
                      <div
                        key={s.label}
                        className="rounded-2xl border border-line bg-card px-3 py-3 text-center md:text-left"
                      >
                        <dt className="text-[11px] font-medium text-ink-400">{s.label}</dt>
                        <dd className="font-serif-display mt-0.5 text-[15px] font-semibold tabular-nums text-ink-900">
                          {s.value}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  <div className="mt-3 flex w-full flex-col gap-3 md:hidden">
                    {progressCard}
                    {primaryActions}
                  </div>

                  <div className="mt-4 w-full rounded-2xl border border-line bg-card px-4 py-4 text-left sm:px-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                      About this book
                    </p>
                    {description ? (
                      <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-600">{description}</p>
                    ) : loading ? (
                      <p className="mt-1.5 flex items-center gap-1.5 text-[13.5px] leading-relaxed text-ink-400" aria-live="polite">
                        <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
                        Loading details from Open Library…
                      </p>
                    ) : details ? (
                      <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-600">
                        {book.title} by {book.author}
                        {book.totalPages > 0 ? ` — ${book.totalPages} pages` : ""}. No description
                        found on Open Library yet.
                      </p>
                    ) : (
                      <div className="mt-1.5">
                        <p className="text-[13.5px] leading-relaxed text-ink-600">
                          {loadFailed
                            ? `Couldn't find this book on Open Library — check your connection and try again.`
                            : `Pull the full entry — description, subjects and rating — from Open Library. It's saved to your shelf, so this loads just once.`}
                        </p>
                        <button
                          onClick={loadDetails}
                          className="mt-2.5 inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-cream-50 px-4 text-[13px] font-medium text-ink-900 transition-colors hover:bg-cream-100"
                        >
                          <ArrowUpRight className="h-4 w-4 text-forest-600" strokeWidth={2} />
                          {loadFailed ? "Try again" : "Load book details"}
                        </button>
                      </div>
                    )}
                    {details?.workUrl ? (
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                        <Link
                          href={details.workUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-forest-600 hover:text-forest-700"
                        >
                          View full entry on Open Library
                          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
                        </Link>
                        <button
                          onClick={loadDetails}
                          disabled={loading || detailsFresh}
                          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-ink-400 transition-colors hover:text-ink-600 disabled:opacity-60"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} strokeWidth={2} />
                          {loading ? "Refreshing…" : detailsFresh ? "Up to date" : "Refresh"}
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {details && details.subjects && details.subjects.length > 0 ? (
                    <div className="mt-3 flex w-full flex-wrap gap-1.5">
                      {details.subjects.map((s) => (
                        <span
                          key={s}
                          className="rounded-full border border-line bg-card px-3 py-1 text-[12px] text-ink-600"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <button
                    onClick={() => {
                      setDeleteError(null);
                      setConfirming(true);
                    }}
                    className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#9a5b5b] transition-colors hover:text-[#7d4444] dark:text-[#d69f9f] dark:hover:text-[#e2b8b8]"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.9} />
                    Delete this book
                  </button>
                </div>
              </StatusEditor>
            </div>
          </div>
        </main>

        {confirming ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center px-6"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-book-title"
            aria-describedby="delete-book-message"
          >
            <div
              aria-hidden
              className="absolute inset-0 bg-ink-900/45 dark:bg-black/65"
              onClick={() => {
                if (!deleting) setConfirming(false);
              }}
            />
            <div className="relative w-full max-w-[340px] rounded-3xl border border-line bg-card p-5 text-center">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#f6e8e8] text-[#9a5b5b] dark:bg-[#3d2b2b] dark:text-[#d69f9f]">
                <TriangleAlert className="h-5 w-5" strokeWidth={1.9} />
              </span>
              <h2
                id="delete-book-title"
                className="font-serif-display mt-3 text-[18px] font-semibold leading-snug text-ink-900"
              >
                Delete “{book.title}”?
              </h2>
              <p id="delete-book-message" className="mt-1.5 text-[13.5px] leading-relaxed text-ink-600">
                This permanently removes the book
                {sessionCount > 0
                  ? ` and its ${sessionCount} reading ${sessionCount === 1 ? "session" : "sessions"}`
                  : ""}
                {" "}from this device and the cloud. This cannot be undone.
              </p>
              {deleteError ? (
                <p className="mt-2 text-[13px] text-[#9a5b5b] dark:text-[#d69f9f]" role="alert">
                  {deleteError}
                </p>
              ) : null}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  onClick={() => setConfirming(false)}
                  disabled={deleting}
                  className="h-11 rounded-2xl border border-line bg-cream-50 text-[14px] font-medium text-ink-900 transition-colors hover:bg-cream-100 disabled:opacity-40"
                >
                  Keep it
                </button>
                <button
                  onClick={() => void confirmDelete()}
                  disabled={deleting}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-[#9a5b5b] text-[14px] font-medium text-cream-50 transition-colors hover:bg-[#7d4444] disabled:opacity-60 dark:bg-[#8a5454] dark:hover:bg-[#9a6464]"
                >
                  {deleting ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
                  ) : null}
                  {deleting ? "Deleting…" : "Delete"}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <BottomNav active="library" desktopOnly />
    </div>
  );
}
