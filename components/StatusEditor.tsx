"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  CircleCheck,
  ShoppingBag,
  ShoppingCart,
} from "lucide-react";
import { STATUS_LABEL, type Book, type BookStatus } from "@/data/books";
import { useBooks } from "@/store/books";

const OPTIONS: { key: BookStatus; icon: typeof BookOpen }[] = [
  { key: "reading", icon: BookOpen },
  { key: "read", icon: BookOpen },
  { key: "want-to-read", icon: Bookmark },
  { key: "want-to-buy", icon: ShoppingCart },
  { key: "already-bought", icon: ShoppingBag },
];

export function StatusIcon({ status, className = "h-4 w-4" }: { status: BookStatus; className?: string }) {
  const found = OPTIONS.find((o) => o.key === status);
  const Icon = found?.icon ?? Bookmark;
  return <Icon className={className} strokeWidth={1.9} />;
}

/**
 * Status picker persisted to the ledger store. Selecting an option saves it
 * immediately, with a quiet transient confirmation.
 */
export default function StatusEditor({
  book,
  header,
  children,
}: {
  book: Book;
  header?: ReactNode;
  children?: ReactNode;
}) {
  const { updateBook } = useBooks();
  const [open, setOpen] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const flashTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
    },
    [],
  );

  const select = (next: BookStatus) => {
    setOpen(false);
    if (next === book.status) return;
    updateBook(book.id, {
      status: next,
      currentPage:
        next === "read" ? book.totalPages : next === book.status ? book.currentPage : 0,
      finishedMonth:
        next === "read" ? (book.finishedMonth ?? new Date().getMonth()) : undefined,
    });
    setSavedFlash(true);
    if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setSavedFlash(false), 2200);
  };

  return (
    <div className="flex flex-col items-center gap-4">
      {header}
      <div className="relative">
        <button
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup="listbox"
          className="flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2 text-[13.5px] font-medium text-ink-900 transition-colors hover:bg-cream-100"
          style={{ boxShadow: "0 1px 2px rgba(43,42,38,0.06)" }}
        >
          <CircleCheck className="h-4 w-4 text-forest-600" strokeWidth={2} />
          {STATUS_LABEL[book.status]}
          <ChevronDown className={`h-4 w-4 text-ink-400 transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={2} />
        </button>

        {open ? (
          <ul
            role="listbox"
            aria-label="Book status"
            className="absolute left-1/2 top-full z-10 mt-2 w-52 -translate-x-1/2 overflow-hidden rounded-2xl border border-line bg-card py-1.5"
            style={{ boxShadow: "0 20px 44px -20px rgba(43,42,38,0.4)" }}
          >
            {OPTIONS.map(({ key, icon: Icon }) => {
              const selected = key === book.status;
              return (
                <li key={key}>
                  <button
                    role="option"
                    aria-selected={selected}
                    onClick={() => select(key)}
                    className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13.5px] transition-colors ${
                      selected ? "bg-cream-100 font-semibold text-ink-900" : "text-ink-600 hover:bg-cream-100"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                    <span className="flex-1">{STATUS_LABEL[key]}</span>
                    {selected ? <Check className="h-4 w-4 text-forest-600" strokeWidth={2.2} /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      {children}

      {savedFlash ? (
        <p
          className="flex items-center gap-1.5 text-[13px] font-medium text-forest-700"
          aria-live="polite"
        >
          <Check className="h-4 w-4" strokeWidth={2.2} />
          Saved to your ledger
        </p>
      ) : null}
    </div>
  );
}
