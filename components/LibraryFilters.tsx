"use client";

import { useRef, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpenText,
  Check,
  ChevronDown,
  Package,
  ShoppingCart,
} from "lucide-react";
import { DismissBackdrop, useDropdownDismiss, useDropdownFlip } from "./useDropdownDismiss";
import {
  KIND_LABEL,
  OWNERSHIP_LABEL,
  STATUS_LABEL,
  type BookStatus,
  type Ownership,
} from "@/data/books";

/**
 * Two dropdown filters — reading status and ownership — in the same visual
 * language as the book details pickers. Independent axes: a book can be
 * "Want to Read" *and* "Lent Out" at the same time.
 */

export type ReadingFilter = "all" | BookStatus;
// "ebook" is a book kind, not an ownership — but it lives in this dropdown
// so users get a one-tap way to see only their ebooks.
export type OwnershipFilter = "all" | Ownership | "ebook";

const READING_OPTIONS: { key: ReadingFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "want-to-read", label: STATUS_LABEL["want-to-read"] },
  { key: "reading", label: STATUS_LABEL.reading },
  { key: "read", label: STATUS_LABEL.read },
];

const OWNERSHIP_OPTIONS: {
  key: OwnershipFilter;
  label: string;
  icon?: typeof Package;
}[] = [
  { key: "all", label: "All" },
  { key: "owned", label: OWNERSHIP_LABEL.owned, icon: Package },
  { key: "want-to-buy", label: OWNERSHIP_LABEL["want-to-buy"], icon: ShoppingCart },
  { key: "lent", label: OWNERSHIP_LABEL.lent, icon: ArrowUpRight },
  { key: "borrowed", label: OWNERSHIP_LABEL.borrowed, icon: ArrowDownLeft },
  { key: "ebook", label: KIND_LABEL.ebook, icon: BookOpenText },
];

function Dropdown({
  id,
  icon: Icon,
  label,
  active,
  open,
  onToggle,
  children,
}: {
  id: string;
  icon: typeof Package;
  label: string;
  active: boolean;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const anchorRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const up = useDropdownFlip(open, anchorRef, menuRef);
  return (
    <div className="relative flex-1">
      <button
        ref={anchorRef}
        onClick={onToggle}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={id}
        className={`flex w-full items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-medium transition-colors ${
          active
            ? "border-forest-600 bg-card text-forest-700"
            : "border-line bg-card text-ink-600 hover:text-ink-900"
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
        <span className="flex-1 truncate text-left">{label}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-ink-400 transition-transform ${open ? "rotate-180" : ""}`}
          strokeWidth={2}
        />
      </button>
      {open ? (
        <>
          <DismissBackdrop onClose={onToggle} />
          <ul
            ref={menuRef}
            role="listbox"
            aria-label={id}
            className={`absolute left-0 z-10 max-h-64 w-full min-w-44 overflow-auto rounded-2xl border border-line bg-card py-1.5 ${
              up ? "bottom-full mb-2" : "top-full mt-2"
            }`}
            style={{ boxShadow: "0 20px 44px -20px rgba(43,42,38,0.4)" }}
          >
            {children}
          </ul>
        </>
      ) : null}
    </div>
  );
}

function Option({
  selected,
  onSelect,
  icon: Icon,
  label,
}: {
  selected: boolean;
  onSelect: () => void;
  icon?: typeof Package;
  label: string;
}) {
  return (
    <li>
      <button
        role="option"
        aria-selected={selected}
        onClick={onSelect}
        className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13.5px] transition-colors ${
          selected
            ? "bg-cream-100 font-semibold text-ink-900"
            : "text-ink-600 hover:bg-cream-100"
        }`}
      >
        {Icon ? <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} /> : null}
        <span className="flex-1 truncate">{label}</span>
        {selected ? <Check className="h-4 w-4 shrink-0 text-forest-600" strokeWidth={2.2} /> : null}
      </button>
    </li>
  );
}

export default function LibraryFilters({
  reading,
  ownership,
  onReadingChange,
  onOwnershipChange,
}: {
  reading: ReadingFilter;
  ownership: OwnershipFilter;
  onReadingChange: (f: ReadingFilter) => void;
  onOwnershipChange: (f: OwnershipFilter) => void;
}) {
  const [open, setOpen] = useState<"reading" | "ownership" | null>(null);
  useDropdownDismiss(open !== null, () => setOpen(null));
  const readingLabel =
    reading === "all" ? "Reading" : READING_OPTIONS.find((o) => o.key === reading)?.label ?? "Reading";
  const ownershipEntry = OWNERSHIP_OPTIONS.find((o) => o.key === ownership);
  const ownershipLabel = ownership === "all" ? "Ownership" : (ownershipEntry?.label ?? "Ownership");

  return (
    <div className="flex gap-2">
      <Dropdown
        id="Filter by reading status"
        icon={BookOpenText}
        label={readingLabel}
        active={reading !== "all"}
        open={open === "reading"}
        onToggle={() => setOpen((v) => (v === "reading" ? null : "reading"))}
      >
        {READING_OPTIONS.map((o) => (
          <Option
            key={o.key}
            selected={o.key === reading}
            onSelect={() => {
              onReadingChange(o.key);
              setOpen(null);
            }}
            label={o.label}
          />
        ))}
      </Dropdown>
      <Dropdown
        id="Filter by ownership"
        icon={Package}
        label={ownershipLabel}
        active={ownership !== "all"}
        open={open === "ownership"}
        onToggle={() => setOpen((v) => (v === "ownership" ? null : "ownership"))}
      >
        {OWNERSHIP_OPTIONS.map((o) => (
          <Option
            key={o.key}
            selected={o.key === ownership}
            onSelect={() => {
              onOwnershipChange(o.key);
              setOpen(null);
            }}
            icon={o.icon}
            label={o.label}
          />
        ))}
      </Dropdown>
    </div>
  );
}
