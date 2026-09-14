"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpenText, LoaderCircle, Search, X } from "lucide-react";
import { searchLibraryBooks, type OpenLibrarySearchHit } from "@/lib/openlibrary";
import { useLocalCover } from "@/lib/covers";
import { DismissBackdrop, useDropdownDismiss, useDropdownFlip } from "./useDropdownDismiss";

function HitCover({ hit }: { hit: OpenLibrarySearchHit }) {
  // Same on-device cache as the library covers: a hit the user picks is
  // already stored locally, and while the photo downloads the icon stands in.
  const src = useLocalCover(hit.coverUrl);
  if (!src) {
    return (
      <span className="flex h-[64px] w-[46px] shrink-0 items-center justify-center rounded-[7px] border border-line bg-cream-100 text-ink-400">
        <BookOpenText className="h-4 w-4" strokeWidth={1.7} />
      </span>
    );
  }
  return (
    <span className="block h-[64px] w-[46px] shrink-0 overflow-hidden rounded-[7px] border border-line bg-cream-100">
      <img
        src={src}
        alt=""
        width={46}
        height={64}
        className="h-full w-full object-cover"
        loading="lazy"
        draggable={false}
      />
    </span>
  );
}

export default function OpenLibrarySearch({
  onSelect,
}: {
  onSelect: (hit: OpenLibrarySearchHit) => void;
}) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<OpenLibrarySearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  useDropdownDismiss(open, () => setOpen(false));
  // Results arrive async, so re-place when the hit count changes.
  const anchorRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const up = useDropdownFlip(open, anchorRef, menuRef, hits.length);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // In-flight search request — aborted when the query changes again, so
  // fast typing never leaves overlapping requests racing to resolve.
  const inFlight = useRef<AbortController | null>(null);

  // Abort any pending search when the box unmounts.
  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
      inFlight.current?.abort();
    };
  }, []);

  // Debounced search runs from the change handler (not an effect), so state
  // updates happen in event/async callbacks only.
  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (timer.current) clearTimeout(timer.current);
    inFlight.current?.abort();
    const q = value.trim();
    if (q.length < 3) {
      setHits([]);
      setSearching(false);
      setFailed(false);
      setOpen(false);
      return;
    }
    setSearching(true);
    setFailed(false);
    timer.current = setTimeout(async () => {
      const controller = new AbortController();
      inFlight.current = controller;
      try {
        const results = await searchLibraryBooks(q, { signal: controller.signal });
        // A newer keystroke already superseded this request — its results
        // are stale, so leave the current state alone.
        if (controller.signal.aborted) return;
        setHits(results);
        setOpen(true);
      } catch {
        if (controller.signal.aborted) return;
        setHits([]);
        setFailed(true);
        setOpen(true);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 450);
  };

  return (
    <div className="relative">
      <div
        ref={anchorRef}
        className="flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2.5"
      >
        <Search className="h-4 w-4 shrink-0 text-ink-400" strokeWidth={2} />
        <input
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          onFocus={() => {
            if (hits.length > 0 || failed) setOpen(true);
          }}
          placeholder="Search by title, author or ISBN…"
          aria-label="Search Open Library by title, author or ISBN"
          autoComplete="off"
          className="w-full bg-transparent text-[14px] text-ink-900 outline-none placeholder:text-ink-400"
        />
        {searching ? (
          <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-ink-400" strokeWidth={2} />
        ) : query ? (
          <button
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              setHits([]);
              setOpen(false);
            }}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-400 hover:bg-cream-100 hover:text-ink-600"
          >
            <X className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        ) : null}
      </div>

      {open ? (
        <>
          <DismissBackdrop onClose={() => setOpen(false)} />
          <div
            ref={menuRef}
            className={`absolute inset-x-0 z-10 overflow-hidden rounded-2xl border border-line bg-card ${
              up ? "bottom-full mb-2" : "top-full mt-2"
            }`}
            style={{ boxShadow: "0 20px 44px -20px rgba(43,42,38,0.4)" }}
          >
          {hits.length > 0 ? (
            <ul className="max-h-72 divide-y divide-cream-200 overflow-y-auto">
              {hits.map((hit) => (
                <li key={hit.key}>
                  <button
                    onClick={() => {
                      onSelect(hit);
                      setOpen(false);
                      setQuery("");
                      setHits([]);
                    }}
                    className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-cream-100/70"
                  >
                    <HitCover hit={hit} />
                    <span className="min-w-0 flex-1">
                      <span className="font-serif-display block truncate text-[14.5px] font-semibold text-ink-900">
                        {hit.title}
                      </span>
                      <span className="block truncate text-[12.5px] text-ink-600">
                        {hit.author}
                        {hit.firstPublishYear ? ` · ${hit.firstPublishYear}` : ""}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-4 text-center text-[13px] text-ink-600">
              {searching
                ? "Searching Open Library…"
                : failed
                  ? "Couldn't reach Open Library — check your connection or add manually below."
                  : `No matches for “${query.trim()}” — try another spelling or add manually below.`}
            </p>
          )}
          </div>
        </>
      ) : null}
    </div>
  );
}
