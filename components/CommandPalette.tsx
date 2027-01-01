"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  ChartNoAxesColumn,
  CornerDownLeft,
  DatabaseBackup,
  HelpCircle,
  House,
  LibraryBig,
  Plus,
  Search,
  Settings,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import type { Book, BookStatus } from "@/data/books";
import { useBooks } from "@/store/books";

const STATUS_LABELS: Record<BookStatus, string> = {
  reading: "Reading",
  read: "Read",
  "want-to-read": "Want to Read",
};

const QUICK_ACTIONS = [
  { id: "add", label: "Add a book", keywords: "new isbn scan ebook", href: "/add", icon: Plus },
  { id: "home", label: "Home", keywords: "dashboard shelf", href: "/home", icon: House },
  { id: "library", label: "Library", keywords: "books collection", href: "/library", icon: LibraryBig },
  { id: "stats", label: "Stats", keywords: "analytics charts pages", href: "/stats", icon: ChartNoAxesColumn },
  { id: "profile", label: "Profile", keywords: "account sync goal", href: "/profile", icon: UserRound },
  { id: "import", label: "Import library", keywords: "goodreads storygraph csv", href: "/import", icon: Upload },
  { id: "backups", label: "Backups", keywords: "export restore json cloud", href: "/backups", icon: DatabaseBackup },
  { id: "settings", label: "Settings", keywords: "theme dark mode accent", href: "/settings", icon: Settings },
  { id: "how-to-use", label: "How to Use", keywords: "guide help", href: "/how-to-use", icon: HelpCircle },
] as const;

type PaletteItem =
  | { kind: "book"; id: string; href: string; book: Book }
  | { kind: "action"; id: string; href: string; label: string; icon: typeof Plus };

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return el.isContentEditable;
}

export default function CommandPalette() {
  const router = useRouter();
  const pathname = usePathname();
  const { books } = useBooks();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const openPalette = useCallback(() => {
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
  }, []);

  const closePalette = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
  }, []);

  // Global keyboard shortcuts (Cmd/Ctrl+K, `/`) and sidebar custom event.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => {
          if (prev) {
            setQuery("");
            setActiveIndex(0);
            return false;
          }
          setQuery("");
          setActiveIndex(0);
          return true;
        });
        return;
      }

      if (
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !open &&
        !isEditableElement(e.target)
      ) {
        const isLanding = pathname === "/";
        const isReader = Boolean(pathname && /^\/book\/[^/]+\/read(?:\/|$)/.test(pathname));
        if (isLanding || isReader) return;
        e.preventDefault();
        openPalette();
      }
    };

    const onOpenEvent = () => openPalette();

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("bookkeeper:open-command-palette", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("bookkeeper:open-command-palette", onOpenEvent);
    };
  }, [open, openPalette, pathname]);

  // Focus input whenever the modal opens.
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const { bookItems, actionItems, allItems } = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matchedBooks: PaletteItem[] = (
      q
        ? books.filter(
            (b) =>
              b.title.toLowerCase().includes(q) ||
              b.author.toLowerCase().includes(q) ||
              b.genre.toLowerCase().includes(q),
          )
        : books.filter((b) => b.status === "reading")
    )
      .slice(0, q ? 6 : 3)
      .map((book) => ({
        kind: "book",
        id: `book:${book.id}`,
        href: `/book/${encodeURIComponent(book.id)}`,
        book,
      }));

    const matchedActions: PaletteItem[] = (
      q
        ? QUICK_ACTIONS.filter(
            (a) =>
              a.label.toLowerCase().includes(q) || a.keywords.toLowerCase().includes(q),
          )
        : QUICK_ACTIONS
    ).map((a) => ({
      kind: "action",
      id: `action:${a.id}`,
      href: a.href,
      label: a.label,
      icon: a.icon,
    }));

    return {
      bookItems: matchedBooks,
      actionItems: matchedActions,
      allItems: [...matchedBooks, ...matchedActions],
    };
  }, [books, query]);

  const safeIndex = allItems.length > 0 ? Math.min(activeIndex, allItems.length - 1) : 0;

  const navigateTo = useCallback(
    (href: string) => {
      closePalette();
      router.push(href);
    },
    [closePalette, router],
  );

  // Modal keyboard navigation (Escape, ArrowUp, ArrowDown, Enter).
  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closePalette();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (allItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % allItems.length);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (allItems.length > 0) {
        setActiveIndex((prev) => (prev - 1 + allItems.length) % allItems.length);
      }
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const target = allItems[safeIndex];
      if (target) navigateTo(target.href);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink-900/45 px-4 pt-[12vh] backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
      onClick={closePalette}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-line bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <Search className="h-[18px] w-[18px] shrink-0 text-ink-400" strokeWidth={1.9} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onInputKeyDown}
            placeholder="Search books by title, author, genre — or jump anywhere…"
            aria-label="Search books and actions"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-ink-900 outline-none placeholder:text-ink-400"
          />
          <button
            type="button"
            onClick={closePalette}
            aria-label="Close quick search"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-cream-100 hover:text-ink-900"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[58vh] overflow-y-auto p-2">
          {allItems.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-[14px] font-medium text-ink-900">No matches for &ldquo;{query}&rdquo;</p>
              <p className="mt-1 text-[12.5px] text-ink-400">
                Try a different title, author, or jump to Add a book.
              </p>
            </div>
          ) : (
            <>
              {bookItems.length > 0 ? (
                <div className="mb-1.5">
                  <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                    {query.trim() ? "Books" : "Currently reading"}
                  </p>
                  <ul role="listbox" aria-label="Books">
                    {bookItems.map((item, idx) => {
                      if (item.kind !== "book") return null;
                      const isSelected = idx === safeIndex;
                      const { book } = item;
                      return (
                        <li key={item.id} role="option" aria-selected={isSelected}>
                          <button
                            type="button"
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => navigateTo(item.href)}
                            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors ${
                              isSelected
                                ? "bg-forest-600/10 text-ink-900 dark:bg-forest-600/20"
                                : "text-ink-900 hover:bg-cream-100"
                            }`}
                          >
                            <span
                              className="flex h-8 w-6 shrink-0 items-center justify-center rounded-md text-cream-50 shadow-xs"
                              style={{ backgroundColor: book.cover.bg || "#435c46" }}
                              aria-hidden
                            >
                              <BookOpen className="h-3.5 w-3.5 opacity-85" strokeWidth={2} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[14px] font-medium text-ink-900">
                                {book.title}
                              </span>
                              <span className="block truncate text-[12px] text-ink-400">
                                {book.author || "Unknown author"}
                                {book.genre ? ` · ${book.genre}` : ""}
                              </span>
                            </span>
                            <span className="shrink-0 rounded-full bg-cream-100 px-2.5 py-0.5 text-[11px] font-medium text-ink-600">
                              {STATUS_LABELS[book.status]}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}

              {actionItems.length > 0 ? (
                <div>
                  <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                    Quick actions
                  </p>
                  <ul role="listbox" aria-label="Quick actions">
                    {actionItems.map((item, actionIdx) => {
                      if (item.kind !== "action") return null;
                      const flatIndex = bookItems.length + actionIdx;
                      const isSelected = flatIndex === safeIndex;
                      const Icon = item.icon;
                      return (
                        <li key={item.id} role="option" aria-selected={isSelected}>
                          <button
                            type="button"
                            onMouseEnter={() => setActiveIndex(flatIndex)}
                            onClick={() => navigateTo(item.href)}
                            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors ${
                              isSelected
                                ? "bg-forest-600/10 text-forest-700 dark:bg-forest-600/20 dark:text-[#9db8a1]"
                                : "text-ink-600 hover:bg-cream-100 hover:text-ink-900"
                            }`}
                          >
                            <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                            <span className="flex-1 text-[14px] font-medium">{item.label}</span>
                            {isSelected ? (
                              <CornerDownLeft className="h-3.5 w-3.5 shrink-0 opacity-70" strokeWidth={2} />
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </>
          )}
        </div>

        {/* Footer keyboard hints */}
        <div className="flex items-center justify-between border-t border-line bg-cream-50/70 px-4 py-2.5 text-[11.5px] text-ink-400">
          <div className="flex items-center gap-3">
            <span>↑↓ navigate</span>
            <span>↵ open</span>
            <span>esc close</span>
          </div>
          <span>⌘K / /</span>
        </div>
      </div>
    </div>
  );
}
