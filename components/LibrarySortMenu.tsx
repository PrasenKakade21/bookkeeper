"use client";

import { useRef, useState } from "react";
import {
  ArrowUpDown,
  BookOpenText,
  CalendarDays,
  Check,
  Clock,
  TrendingUp,
  User,
} from "lucide-react";
import { DismissBackdrop, useDropdownDismiss, useDropdownFlip } from "./useDropdownDismiss";

/**
 * One icon button (same pill language as the view toggle) that opens a
 * dropdown with the library sort options. A dot shows when a non-default
 * sort is active.
 */

export type LibrarySort = "recent" | "title" | "author" | "progress" | "due";

export const LIBRARY_SORT_OPTIONS: {
  key: LibrarySort;
  label: string;
  hint: string;
  icon: typeof Clock;
}[] = [
  { key: "recent", label: "Recently added", hint: "Newest first", icon: Clock },
  { key: "title", label: "Title", hint: "A–Z", icon: BookOpenText },
  { key: "author", label: "Author", hint: "A–Z", icon: User },
  { key: "progress", label: "Progress", hint: "Most read first", icon: TrendingUp },
  { key: "due", label: "Return due", hint: "Soonest first", icon: CalendarDays },
];

const SORT_VALID: LibrarySort[] = ["recent", "title", "author", "progress", "due"];

export function parseLibrarySort(v: unknown): LibrarySort {
  return SORT_VALID.includes(v as LibrarySort) ? (v as LibrarySort) : "recent";
}

export function sortLabel(sort: LibrarySort): string {
  return LIBRARY_SORT_OPTIONS.find((o) => o.key === sort)?.label ?? "Recently added";
}

export default function LibrarySortMenu({
  sort,
  onChange,
}: {
  sort: LibrarySort;
  onChange: (s: LibrarySort) => void;
}) {
  const [open, setOpen] = useState(false);
  useDropdownDismiss(open, () => setOpen(false));
  const anchorRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const up = useDropdownFlip(open, anchorRef, menuRef);
  const custom = sort !== "recent";

  return (
    <div className="relative shrink-0">
      <button
        ref={anchorRef}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Sort library, currently ${sortLabel(sort)}`}
        title={`Sort: ${sortLabel(sort)}`}
        className={`relative flex h-[38px] w-[38px] items-center justify-center rounded-full border transition-colors ${
          custom
            ? "border-forest-600 bg-card text-forest-700"
            : "border-line bg-card text-ink-600 hover:text-ink-900 active:bg-cream-100"
        }`}
      >
        <ArrowUpDown className="h-[18px] w-[18px]" strokeWidth={1.9} />
        {custom ? (
          <span
            aria-hidden
            className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-forest-600"
          />
        ) : null}
      </button>
      {open ? (
        <>
          <DismissBackdrop onClose={() => setOpen(false)} />
          <ul
            ref={menuRef}
            role="listbox"
            aria-label="Sort library"
            className={`absolute right-0 z-10 w-56 overflow-hidden rounded-2xl border border-line bg-card py-1.5 ${
              up ? "bottom-full mb-2" : "top-full mt-2"
            }`}
            style={{ boxShadow: "0 20px 44px -20px rgba(43,42,38,0.4)" }}
          >
            {LIBRARY_SORT_OPTIONS.map(({ key, label, hint, icon: Icon }) => {
              const selected = key === sort;
              return (
                <li key={key}>
                  <button
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(key);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13.5px] transition-colors ${
                      selected
                        ? "bg-cream-100 font-semibold text-ink-900"
                        : "text-ink-600 hover:bg-cream-100"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                    <span className="flex-1 truncate">{label}</span>
                    <span className="shrink-0 text-[11px] tabular-nums text-ink-400">{hint}</span>
                    {selected ? (
                      <Check className="h-4 w-4 shrink-0 text-forest-600" strokeWidth={2.2} />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </div>
  );
}
