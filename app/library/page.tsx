"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { BookOpenText, Plus, Search, X } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import BookListRow, { OwnershipPill, StatusPill } from "@/components/BookListRow";
import BookCover from "@/components/BookCover";
import LibraryFilters, { type OwnershipFilter, type ReadingFilter } from "@/components/LibraryFilters";
import LibraryViewToggle, { type LibraryView } from "@/components/LibraryViewToggle";
import { useBooks } from "@/store/books";
import type { Book } from "@/data/books";

const VIEW_KEY = "bookkeeper:library-view:v1";
const VIEW_VALID: LibraryView[] = ["list", "grid", "covers"];

function loadView(): LibraryView {
  try {
    const v = window.localStorage.getItem(VIEW_KEY);
    return VIEW_VALID.includes(v as LibraryView) ? (v as LibraryView) : "list";
  } catch {
    return "list";
  }
}

const READING_VALID: ReadingFilter[] = ["all", "want-to-read", "reading", "read"];
const OWNERSHIP_VALID: OwnershipFilter[] = ["all", "owned", "want-to-buy", "lent", "borrowed"];

function GridCard({ book }: { book: Book }) {
  return (
    <li>
      <Link
        href={`/book/${book.id}`}
        aria-label={`View details for ${book.title}`}
        className="flex h-full flex-col items-center rounded-3xl border border-line bg-card px-3 pb-3 pt-4 text-center transition-colors hover:bg-cream-100/40"
        style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
      >
        <BookCover book={book} size="featured" />
        <p className="font-serif-display mt-3 line-clamp-2 w-full text-[14px] font-semibold leading-snug text-ink-900">
          {book.title}
        </p>
        <p className="mt-0.5 w-full truncate text-[12px] text-ink-600">{book.author}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
          <StatusPill status={book.status} />
          {book.ownership ? (
            <OwnershipPill ownership={book.ownership} loanName={book.loanName} />
          ) : null}
        </div>
      </Link>
    </li>
  );
}

function LibraryContent() {
  const { books } = useBooks();
  const params = useSearchParams();
  const initialReading = params.get("status");
  const initialOwnership = params.get("ownership");
  const [reading, setReading] = useState<ReadingFilter>(
    READING_VALID.includes(initialReading as ReadingFilter)
      ? (initialReading as ReadingFilter)
      : "all",
  );
  const [ownership, setOwnership] = useState<OwnershipFilter>(
    OWNERSHIP_VALID.includes(initialOwnership as OwnershipFilter)
      ? (initialOwnership as OwnershipFilter)
      : "all",
  );
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [view, setView] = useState<LibraryView>(loadView);

  const changeView = (v: LibraryView) => {
    setView(v);
    try {
      window.localStorage.setItem(VIEW_KEY, v);
    } catch {
      // View preference is best-effort.
    }
  };

  const filtered = reading !== "all" || ownership !== "all" || query.trim() !== "";
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books
      .filter((b) => (reading === "all" ? true : b.status === reading))
      .filter((b) => (ownership === "all" ? true : b.ownership === ownership))
      .filter((b) =>
        q ? `${b.title} ${b.author}`.toLowerCase().includes(q) : true,
      )
      .sort((a, b) => b.addedOrder - a.addedOrder);
  }, [books, reading, ownership, query]);

  return (
    <div className="flex min-h-dvh justify-center bg-cream-100">
      <div className="relative min-h-dvh w-full max-w-[430px] bg-cream-50 pb-32 sm:border-x sm:border-line">
        <main className="px-5 pt-6">
          <header className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-serif-display text-[26px] font-semibold leading-tight text-ink-900">
                My Library
              </h1>
              <p className="mt-0.5 text-[13px] tabular-nums text-ink-600">
                {results.length} {results.length === 1 ? "book" : "books"}
                {filtered ? " · filtered" : " · in total"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/add"
                aria-label="Add a book"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-forest-600 text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
                style={{ boxShadow: "0 8px 20px -10px rgba(55,78,59,0.6)" }}
              >
                <Plus className="h-5 w-5" strokeWidth={2.2} />
              </Link>
              <button
                aria-label={searchOpen ? "Close search" : "Search library"}
                aria-expanded={searchOpen}
                onClick={() => {
                  setSearchOpen((v) => !v);
                  setQuery("");
                }}
                className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                  searchOpen
                    ? "border-forest-600 bg-forest-600 text-cream-50"
                    : "border-line bg-card text-ink-600 hover:text-ink-900"
                }`}
              >
                <Search className="h-[18px] w-[18px]" strokeWidth={1.9} />
              </button>
            </div>
          </header>

          {searchOpen ? (
            <div className="mt-4 flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-ink-400" strokeWidth={2} />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by title or author…"
                aria-label="Search by title or author"
                className="w-full bg-transparent text-[14px] text-ink-900 outline-none placeholder:text-ink-400"
              />
              {query ? (
                <button
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-cream-100 hover:text-ink-600"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="mt-4 flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <LibraryFilters
                reading={reading}
                ownership={ownership}
                onReadingChange={setReading}
                onOwnershipChange={setOwnership}
              />
            </div>
            <LibraryViewToggle view={view} onChange={changeView} />
          </div>

          {results.length > 0 ? (
            view === "list" ? (
              <div
                className="mt-4 rounded-3xl border border-line bg-card px-4 py-2"
                style={{ boxShadow: "0 12px 32px -24px rgba(43,42,38,0.3)" }}
              >
                <ul>
                  {results.map((b) => (
                    <BookListRow key={b.id} book={b} showStatus />
                  ))}
                </ul>
              </div>
            ) : view === "grid" ? (
              <ul className="mt-4 grid grid-cols-2 gap-3">
                {results.map((b) => (
                  <GridCard key={b.id} book={b} />
                ))}
              </ul>
            ) : (
              <ul className="mt-4 grid grid-cols-4 gap-3">
                {results.map((b) => (
                  <li key={b.id}>
                    <Link
                      href={`/book/${b.id}`}
                      aria-label={`View details for ${b.title}`}
                      className="block transition-transform hover:scale-[1.03] active:scale-[0.98]"
                    >
                      <BookCover book={b} size="fluid" />
                    </Link>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <div className="mt-4 flex flex-col items-center gap-2 rounded-3xl border border-dashed border-line bg-card px-6 py-12 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-cream-100 text-ink-400">
                <BookOpenText className="h-5 w-5" strokeWidth={1.7} />
              </span>
              <p className="font-serif-display text-[16px] font-semibold text-ink-900">
                Nothing here yet
              </p>
              <p className="max-w-55 text-[13px] leading-relaxed text-ink-600">
                {query
                  ? `No matches for “${query.trim()}”. Try another title or author.`
                  : "No books with this status. Add one when you're ready."}
              </p>
              <button
                onClick={() => {
                  setQuery("");
                  setReading("all");
                  setOwnership("all");
                }}
                className="mt-2 rounded-full border border-line px-4 py-2 text-[13px] font-medium text-ink-600 transition-colors hover:bg-cream-100 hover:text-ink-900"
              >
                Clear filters
              </button>
            </div>
          )}
        </main>

        <BottomNav active="library" />
      </div>
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense>
      <LibraryContent />
    </Suspense>
  );
}
