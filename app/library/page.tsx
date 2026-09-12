"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BookOpenText, Search, X } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import BookListRow from "@/components/BookListRow";
import FilterChips, { type LibraryFilter } from "@/components/FilterChips";
import { useBooks } from "@/store/books";

const VALID: LibraryFilter[] = [
  "all",
  "read",
  "reading",
  "want-to-read",
  "want-to-buy",
  "already-bought",
];

function LibraryContent() {
  const { books } = useBooks();
  const params = useSearchParams();
  const initial = params.get("status");
  const [filter, setFilter] = useState<LibraryFilter>(
    VALID.includes(initial as LibraryFilter) ? (initial as LibraryFilter) : "all",
  );
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books
      .filter((b) => (filter === "all" ? true : b.status === filter))
      .filter((b) =>
        q ? `${b.title} ${b.author}`.toLowerCase().includes(q) : true,
      )
      .sort((a, b) => b.addedOrder - a.addedOrder);
  }, [books, filter, query]);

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
                {filter !== "all" || query ? " · filtered" : " · in total"}
              </p>
            </div>
            <button
              aria-label={searchOpen ? "Close search" : "Search library"}
              aria-expanded={searchOpen}
              onClick={() => {
                setSearchOpen((v) => !v);
                setQuery("");
              }}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${
                searchOpen
                  ? "border-forest-600 bg-forest-600 text-cream-50"
                  : "border-line bg-card text-ink-600 hover:text-ink-900"
              }`}
            >
              <Search className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </button>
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

          <div className="mt-4">
            <FilterChips value={filter} onChange={setFilter} />
          </div>

          {results.length > 0 ? (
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
                  setFilter("all");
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
