"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  CircleCheck,
  Package,
  ShoppingCart,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  OWNERSHIP_LABEL,
  STATUS_LABEL,
  formatLoanDate,
  fromDateInputValue,
  hasLoan,
  isOverdue,
  overdueDays,
  toDateInputValue,
  type Book,
  type BookStatus,
  type Ownership,
} from "@/data/books";
import { useBooks } from "@/store/books";
import { DismissBackdrop, useDropdownDismiss, useDropdownFlip } from "./useDropdownDismiss";

const READING_OPTIONS: { key: BookStatus; icon: typeof BookOpen }[] = [
  { key: "want-to-read", icon: Bookmark },
  { key: "reading", icon: BookOpen },
  { key: "read", icon: BookOpen },
];

const OWNERSHIP_OPTIONS: { key: Ownership | undefined; icon: typeof Package }[] = [
  { key: "owned", icon: Package },
  { key: "want-to-buy", icon: ShoppingCart },
  { key: "lent", icon: ArrowUpRight },
  { key: "borrowed", icon: ArrowDownLeft },
  { key: undefined, icon: X },
];

export function StatusIcon({ status, className = "h-4 w-4" }: { status: BookStatus; className?: string }) {
  const found = READING_OPTIONS.find((o) => o.key === status);
  const Icon = found?.icon ?? Bookmark;
  return <Icon className={className} strokeWidth={1.9} />;
}

/** One-line recap under the pickers, e.g. "Mara lent you this, return it by Sep 20". */
function loanSummary(book: Book): string | null {
  if (!hasLoan(book.ownership)) return null;
  const name = book.loanName?.trim();
  const base =
    book.ownership === "lent"
      ? name
        ? `You lent this to ${name}`
        : "You lent this out"
      : name
        ? `${name} lent you this`
        : "Someone lent you this";
  if (book.loanReturnBy) {
    const due =
      book.ownership === "lent"
        ? `due back ${formatLoanDate(book.loanReturnBy)}`
        : `return it by ${formatLoanDate(book.loanReturnBy)}`;
    return `${base}, ${due}`;
  }
  if (book.loanDate) return `${base} on ${formatLoanDate(book.loanDate)}`;
  return name ? base : null;
}

/**
 * Reading-status + ownership pickers persisted to the ledger store. The two
 * axes are independent: a book can be Want to Read *and* Owned. Selecting
 * an option saves it immediately, with a quiet transient confirmation.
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
  const [open, setOpen] = useState<"reading" | "ownership" | null>(null);
  useDropdownDismiss(open !== null, () => setOpen(null));
  // Flip either menu above its pill when it would overflow the viewport bottom.
  const readingAnchorRef = useRef<HTMLButtonElement>(null);
  const readingMenuRef = useRef<HTMLUListElement>(null);
  const readingUp = useDropdownFlip(open === "reading", readingAnchorRef, readingMenuRef);
  const ownershipAnchorRef = useRef<HTMLButtonElement>(null);
  const ownershipMenuRef = useRef<HTMLUListElement>(null);
  const ownershipUp = useDropdownFlip(open === "ownership", ownershipAnchorRef, ownershipMenuRef);
  const [savedFlash, setSavedFlash] = useState(false);
  const flashTimer = useRef<number | null>(null);
  // Loan dialog: opens right after picking Lent Out / Borrowed so the
  // who/when/due is captured up front instead of scrolled to below.
  const [loanDialog, setLoanDialog] = useState<"lent" | "borrowed" | null>(null);
  const [dlgName, setDlgName] = useState("");
  const [dlgDate, setDlgDate] = useState("");
  const [dlgReturnBy, setDlgReturnBy] = useState("");

  useEffect(
    () => () => {
      if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
    },
    [],
  );

  // Escape closes the loan dialog (cancel — the ownership pick itself stays).
  useEffect(() => {
    if (!loanDialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLoanDialog(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [loanDialog]);

  const flash = () => {
    setSavedFlash(true);
    if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setSavedFlash(false), 2200);
  };

  const selectReading = (next: BookStatus) => {
    setOpen(null);
    if (next === book.status) return;
    updateBook(book.id, {
      status: next,
      currentPage:
        next === "read" ? book.totalPages : next === book.status ? book.currentPage : 0,
      finishedMonth:
        next === "read" ? (book.finishedMonth ?? new Date().getMonth()) : undefined,
    });
    flash();
  };

  const openLoanDialog = (kind: "lent" | "borrowed") => {
    // Prefill from the saved loan when re-opening for the same kind (an
    // edit); otherwise start fresh with today as the date.
    const sameKind = book.ownership === kind;
    setDlgName(sameKind ? (book.loanName ?? "") : "");
    // Handler-only (called from the ownership pick onClick): today is the
    // sensible default for a brand-new loan.
    // eslint-disable-next-line react-hooks/purity
    setDlgDate(sameKind ? toDateInputValue(book.loanDate) : toDateInputValue(Date.now()));
    setDlgReturnBy(sameKind ? toDateInputValue(book.loanReturnBy) : "");
    setLoanDialog(kind);
  };

  const saveLoanDialog = () => {
    if (!loanDialog) return;
    const name = dlgName.trim();
    updateBook(book.id, {
      ownership: loanDialog,
      loanName: name === "" ? undefined : name,
      loanDate: fromDateInputValue(dlgDate),
      loanReturnBy: fromDateInputValue(dlgReturnBy),
    });
    setLoanDialog(null);
    flash();
  };

  const selectOwnership = (next: Ownership | undefined) => {
    setOpen(null);
    if (next === "lent" || next === "borrowed") {
      // Entering a loan: save the pick, keep any existing who/when/due,
      // and pop the dialog so the details are captured immediately.
      if (next !== book.ownership) updateBook(book.id, { ownership: next });
      openLoanDialog(next);
      return;
    }
    if (next === book.ownership) return;
    updateBook(book.id, {
      ownership: next,
      loanName: undefined,
      loanDate: undefined,
      loanReturnBy: undefined,
    });
    flash();
  };

  const summary = loanSummary(book);
  const overdue = isOverdue(book);
  const lateBy = overdue ? overdueDays(book) : 0;

  return (
    <div className="flex flex-col items-center gap-3">
      {header}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <div className="relative">
          <button
            ref={readingAnchorRef}
            onClick={() => setOpen((v) => (v === "reading" ? null : "reading"))}
            aria-expanded={open === "reading"}
            aria-haspopup="listbox"
            aria-label="Reading status"
            className="flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2 text-[13.5px] font-medium text-ink-900 transition-colors hover:bg-cream-100"
            style={{ boxShadow: "0 1px 2px rgba(43,42,38,0.06)" }}
          >
            <CircleCheck className="h-4 w-4 text-forest-600" strokeWidth={2} />
            {STATUS_LABEL[book.status]}
            <ChevronDown className={`h-4 w-4 text-ink-400 transition-transform ${open === "reading" ? "rotate-180" : ""}`} strokeWidth={2} />
          </button>

          {open === "reading" ? (
            <>
              <DismissBackdrop onClose={() => setOpen(null)} />
              <ul
                ref={readingMenuRef}
                role="listbox"
                aria-label="Reading status"
                className={`absolute left-1/2 z-10 w-52 -translate-x-1/2 overflow-hidden rounded-2xl border border-line bg-card py-1.5 ${
                  readingUp ? "bottom-full mb-2" : "top-full mt-2"
                }`}
                style={{ boxShadow: "0 20px 44px -20px rgba(43,42,38,0.4)" }}
              >
              {READING_OPTIONS.map(({ key, icon: Icon }) => {
                const selected = key === book.status;
                return (
                  <li key={key}>
                    <button
                      role="option"
                      aria-selected={selected}
                      onClick={() => selectReading(key)}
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
            </>
          ) : null}
        </div>

        <div className="relative">
          <button
            ref={ownershipAnchorRef}
            onClick={() => setOpen((v) => (v === "ownership" ? null : "ownership"))}
            aria-expanded={open === "ownership"}
            aria-haspopup="listbox"
            aria-label="Ownership"
            className="flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2 text-[13.5px] font-medium text-ink-900 transition-colors hover:bg-cream-100"
            style={{ boxShadow: "0 1px 2px rgba(43,42,38,0.06)" }}
          >
            <Package className="h-4 w-4 text-forest-600" strokeWidth={2} />
            {book.ownership ? OWNERSHIP_LABEL[book.ownership] : "Not owned"}
            <ChevronDown className={`h-4 w-4 text-ink-400 transition-transform ${open === "ownership" ? "rotate-180" : ""}`} strokeWidth={2} />
          </button>

          {open === "ownership" ? (
            <>
              <DismissBackdrop onClose={() => setOpen(null)} />
              <ul
                ref={ownershipMenuRef}
                role="listbox"
                aria-label="Ownership"
                className={`absolute left-1/2 z-10 w-52 -translate-x-1/2 overflow-hidden rounded-2xl border border-line bg-card py-1.5 ${
                  ownershipUp ? "bottom-full mb-2" : "top-full mt-2"
                }`}
                style={{ boxShadow: "0 20px 44px -20px rgba(43,42,38,0.4)" }}
              >
              {OWNERSHIP_OPTIONS.map(({ key, icon: Icon }) => {
                const selected = key === book.ownership;
                const label = key ? OWNERSHIP_LABEL[key] : "Neither";
                return (
                  <li key={label}>
                    <button
                      role="option"
                      aria-selected={selected}
                      onClick={() => selectOwnership(key)}
                      className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13.5px] transition-colors ${
                        selected ? "bg-cream-100 font-semibold text-ink-900" : "text-ink-600 hover:bg-cream-100"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                      <span className="flex-1">{label}</span>
                      {selected ? <Check className="h-4 w-4 text-forest-600" strokeWidth={2.2} /> : null}
                    </button>
                  </li>
                );
              })}
              </ul>
            </>
          ) : null}
        </div>
      </div>

      {summary ? (
        <p
          className={`flex items-center gap-1.5 rounded-full px-4 py-1 text-center text-[13px] ${
            overdue
              ? "bg-[#f6e8e8] font-semibold text-[#7d2f2f] dark:bg-[#3d2b2b] dark:text-[#e2b8b8]"
              : "text-ink-600"
          }`}
          aria-live="polite"
        >
          {overdue ? (
            <TriangleAlert className="h-4 w-4 shrink-0" strokeWidth={2} />
          ) : book.ownership === "lent" ? (
            <ArrowUpRight className="h-4 w-4 shrink-0 text-forest-600" strokeWidth={2} />
          ) : (
            <ArrowDownLeft className="h-4 w-4 shrink-0 text-forest-600" strokeWidth={2} />
          )}
          {summary}
          {overdue ? ` — ${lateBy} ${lateBy === 1 ? "day" : "days"} overdue` : ""}
        </p>
      ) : null}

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

      {loanDialog ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-5"
          role="dialog"
          aria-modal="true"
          aria-label={loanDialog === "lent" ? "Who did you lend it to?" : "Who lent it to you?"}
        >
          <button
            aria-label="Cancel"
            onClick={() => setLoanDialog(null)}
            className="absolute inset-0 bg-ink-900/40"
          />
          <div
            className="relative w-full max-w-[340px] rounded-3xl border border-line bg-card px-5 py-5"
            style={{ boxShadow: "0 32px 64px -24px rgba(43,42,38,0.5)" }}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cream-100 text-forest-700">
                {loanDialog === "lent" ? (
                  <ArrowUpRight className="h-[18px] w-[18px]" strokeWidth={1.9} />
                ) : (
                  <ArrowDownLeft className="h-[18px] w-[18px]" strokeWidth={1.9} />
                )}
              </span>
              <div className="flex-1">
                <h2 className="font-serif-display text-[17px] font-semibold text-ink-900">
                  {loanDialog === "lent" ? "Who did you lend it to?" : "Who lent it to you?"}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-ink-400">
                  So your ledger remembers, not just you
                </p>
              </div>
              <button
                onClick={() => setLoanDialog(null)}
                aria-label="Close"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-cream-100 hover:text-ink-900"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>

            <label className="mt-4 block">
              <span className="mb-1 block text-[12px] font-medium text-ink-600">
                {loanDialog === "lent" ? "Lent to" : "Borrowed from"}
              </span>
              <input
                value={dlgName}
                onChange={(e) => setDlgName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveLoanDialog();
                }}
                placeholder="Name"
                autoComplete="off"
                autoFocus
                className="w-full rounded-xl border border-line bg-cream-50 px-3 py-2.5 text-[14px] text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-forest-500"
              />
            </label>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[12px] font-medium text-ink-600">Date</span>
                <input
                  type="date"
                  value={dlgDate}
                  onChange={(e) => setDlgDate(e.target.value)}
                  aria-label="Loan date"
                  className="w-full rounded-xl border border-line bg-cream-50 px-3 py-2.5 text-[13.5px] text-ink-900 outline-none transition-colors focus:border-forest-500"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[12px] font-medium text-ink-600">
                  Return by <span className="font-normal text-ink-400">(optional)</span>
                </span>
                <input
                  type="date"
                  value={dlgReturnBy}
                  onChange={(e) => setDlgReturnBy(e.target.value)}
                  aria-label="Return by date (optional)"
                  className="w-full rounded-xl border border-line bg-cream-50 px-3 py-2.5 text-[13.5px] text-ink-900 outline-none transition-colors focus:border-forest-500"
                />
              </label>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                onClick={() => setLoanDialog(null)}
                className="flex-1 rounded-full border border-line bg-card px-4 py-2.5 text-[14px] font-medium text-ink-600 transition-colors hover:bg-cream-100"
              >
                Cancel
              </button>
              <button
                onClick={saveLoanDialog}
                className="flex-1 rounded-full bg-forest-600 px-4 py-2.5 text-[14px] font-semibold text-cream-50 transition-colors hover:bg-forest-700 active:bg-forest-800"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
