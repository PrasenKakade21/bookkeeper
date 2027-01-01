"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  BookOpenText,
  ChevronDown,
  LoaderCircle,
  X,
} from "lucide-react";
import BackButton from "@/components/BackButton";
import BookCover from "@/components/BookCover";
import BottomNav from "@/components/BottomNav";
import OpenLibrarySearch from "@/components/OpenLibrarySearch";
import { useBooks } from "@/store/books";
import { coverProxyUrl, ensureLocalCover } from "@/lib/covers";
import type { OpenLibrarySearchHit } from "@/lib/openlibrary";
import type { Book } from "@/data/books";

// Same shelf as the add page — plus the book's own value when it came
// from an import with something unexpected.
const GENRES = [
  "Fiction",
  "Fantasy",
  "Sci-Fi",
  "Memoir",
  "History",
  "Self Help",
  "Philosophy",
  "Spirituality",
  "Technology",
  "Science",
  "Poetry",
  "Other",
];

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-ink-900">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full rounded-2xl border border-line bg-card px-4 py-3 text-[14px] text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-forest-500";

export default function EditBookPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { getBook, updateBook, ready } = useBooks();
  const book = ready ? getBook(params.id) : undefined;

  // Hooks before any early return — seeded once the book is available.
  const [title, setTitle] = useState<string | null>(null);
  const [author, setAuthor] = useState<string | null>(null);
  const [pages, setPages] = useState<string | null>(null);
  const [genre, setGenre] = useState<string | null>(null);
  const [year, setYear] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);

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

  // Seed the form from the book on first render with data.
  const current = {
    title: title ?? book.title,
    author: author ?? book.author,
    pages: pages ?? (book.totalPages > 0 ? `${book.totalPages}` : ""),
    genre: genre ?? book.genre,
    year: year ?? (book.publishYear ? `${book.publishYear}` : ""),
    coverUrl: coverUrl === undefined ? (book.coverUrl ?? null) : coverUrl,
  };
  const canSave = current.title.trim().length > 0 && !saving;
  const isRemoteCover = !!current.coverUrl && /^https?:\/\//.test(current.coverUrl);
  const genreOptions = GENRES.includes(current.genre)
    ? GENRES
    : [current.genre, ...GENRES];

  // Typographic preview for the cover block — mirrors the add page.
  const preview: Book = {
    ...book,
    title: current.title.trim() || "Book title",
    author: current.author.trim() || "Author name",
  };

  // A search hit overwrites the form — same prefill as the add page.
  const applyHit = (hit: OpenLibrarySearchHit) => {
    setTitle(hit.title);
    setAuthor(hit.author === "Unknown" ? "" : hit.author);
    setPages(hit.pages ? `${hit.pages}` : "");
    setYear(hit.firstPublishYear ? `${hit.firstPublishYear}` : "");
    setCoverUrl(hit.coverUrl);
  };

  const save = async () => {    if (!canSave) return;
    const totalPages = Math.max(0, parseInt(current.pages.replace(/[^0-9]/g, ""), 10) || 0);
    const parsedYear = parseInt(current.year.replace(/[^0-9]/g, ""), 10);
    const publishYear =
      current.year.trim() !== "" && Number.isFinite(parsedYear) ? parsedYear : null;
    setSaving(true);
    try {
      await updateBook(book.id, {
        title: current.title.trim(),
        author: current.author.trim(),
        totalPages,
        // Keep progress inside the book when the page count shrinks.
        currentPage:
          totalPages > 0 ? Math.min(book.currentPage, totalPages) : book.currentPage,
        genre: current.genre,
        publishYear,
        coverUrl: current.coverUrl ?? undefined,
      });
      if (current.coverUrl) void ensureLocalCover(current.coverUrl);
    } finally {
      setSaving(false);
    }
    router.push(`/book/${book.id}`);
  };

  return (
    <div className="min-h-dvh bg-cream-50 md:pl-60 lg:pl-64">
      <div className="relative mx-auto min-h-dvh w-full max-w-2xl px-5 pb-16 pt-6 sm:px-8 md:pt-10">
        <main>
          <div className="flex items-center gap-3">
            <BackButton fallbackHref={`/book/${book.id}`} />
            <h1 className="font-serif-display flex-1 text-center text-[20px] font-semibold text-ink-900 md:text-[24px]">
              Edit Book
            </h1>
            <span className="w-10" aria-hidden />
          </div>

          <div className="mt-5">
            <OpenLibrarySearch onSelect={applyHit} />
          </div>

          <div className="mt-6 flex flex-col gap-4">
            <Field label="Title">
              <input
                value={current.title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Book title"
                aria-label="Book title"
                className={inputCls}
              />
            </Field>

            <Field label="Author">
              <input
                value={current.author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Author name"
                aria-label="Author name"
                autoComplete="off"
                className={inputCls}
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Pages">
                <input
                  value={current.pages}
                  onChange={(e) => setPages(e.target.value)}
                  placeholder="e.g. 320"
                  aria-label="Total pages"
                  inputMode="numeric"
                  autoComplete="off"
                  className={inputCls}
                />
              </Field>
              <Field label="Published">
                <input
                  value={current.year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="e.g. 1997"
                  aria-label="Publish year"
                  inputMode="numeric"
                  autoComplete="off"
                  className={inputCls}
                />
              </Field>
            </div>

            <Field label="Genre">
              <span className="relative block">
                <select
                  value={current.genre}
                  onChange={(e) => setGenre(e.target.value)}
                  aria-label="Genre"
                  className={`${inputCls} appearance-none pr-10`}
                >
                  {genreOptions.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" strokeWidth={2} />
              </span>
            </Field>

            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-ink-900">
                Cover
              </span>
              <div className="flex items-center gap-4 rounded-2xl border border-line bg-card p-3.5">
                {isRemoteCover ? (
                  <span className="block h-[96px] w-[68px] shrink-0 overflow-hidden rounded-[8px] border border-line">
                    <Image
                      src={coverProxyUrl(current.coverUrl as string)}
                      alt="Current cover"
                      width={68}
                      height={96}
                      className="h-full w-full object-cover"
                    />
                  </span>
                ) : (
                  <BookCover book={preview} size="row" />
                )}
                <div className="min-w-0 flex-1">
                  {isRemoteCover ? (
                    <>
                      <p className="text-[13px] font-medium text-ink-900">Illustrated cover</p>
                      <p className="mt-0.5 text-[12.5px] text-ink-600">
                        From Open Library.
                      </p>
                      <button
                        onClick={() => setCoverUrl(null)}
                        className="mt-1.5 inline-flex items-center gap-1 text-[12.5px] font-medium text-ink-600 hover:text-ink-900"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={2} />
                        Use typographic cover instead
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-[13px] font-medium text-ink-900">Typographic cover</p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-600">
                        Back on the book page you can fetch an illustrated cover
                        from Open Library.
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>

            <p className="text-[12.5px] leading-relaxed text-ink-400">
              Reading status, ownership and loans are changed on the book page
              itself — this form is for the book&apos;s details.
            </p>

            <button
              onClick={save}
              disabled={!canSave}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-forest-600 text-[15px] font-medium text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? (
                <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} />
              ) : null}
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </main>
      </div>

      <BottomNav active="library" desktopOnly />
    </div>
  );
}
